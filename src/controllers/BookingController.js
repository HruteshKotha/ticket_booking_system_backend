const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');
const { sequelize, Booking, BookingItem, ShowSeat, SeatHold, Show, Seat, Offer, Event, EventTicketType, Movie, Screen, Theatre, Notification, Reward, RewardTransaction, GiftCard, GiftCardTransaction } = require('../models');
const { Op } = require('sequelize');

const CONVENIENCE_FEE_PERCENT = 0.03; // 3%
const TAX_PERCENT = 0.18; // 18% GST on convenience fee

class BookingController {
  static async myBookings(req, res, next) {
    try {
      const { status, type, page = 1, limit = 10 } = req.query;
      const where = { user_id: req.user.user_id };
      if (status) where.booking_status = status;
      if (type === 'event') {
        where.event_id = { [Op.ne]: null };
      } else if (type === 'movie') {
        where.show_id = { [Op.ne]: null };
      }

      const { rows: bookings, count } = await Booking.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
        order: [['created_at', 'DESC']],
        include: [
          {
            model: Show,
            as: 'show',
            include: [
              { model: Movie, as: 'movie' },
              {
                model: Screen,
                as: 'screen',
                include: [{ model: Theatre, as: 'theatre' }],
              },
            ],
          },
          {
            model: Event,
            as: 'event',
          },
          {
            model: BookingItem,
            as: 'items',
            include: [
              {
                model: ShowSeat,
                as: 'showSeat',
                include: [{ model: Seat, as: 'seat' }],
              },
              {
                model: EventTicketType,
                as: 'ticketType',
              },
            ],
          },
        ],
      });
      return res.json({ success: true, data: { bookings, total: count } });
    } catch (error) { next(error); }
  }

  static async getBooking(req, res, next) {
    try {
      const booking = await Booking.findOne({
        where: { booking_id: req.params.id, user_id: req.user.user_id },
        include: [
          {
            model: BookingItem,
            as: 'items',
            include: [
              {
                model: ShowSeat,
                as: 'showSeat',
                include: [{ model: Seat, as: 'seat' }],
              },
              {
                model: EventTicketType,
                as: 'ticketType',
              },
            ],
          },
          {
            model: Show,
            as: 'show',
            include: [
              { model: Movie, as: 'movie' },
              {
                model: Screen,
                as: 'screen',
                include: [{ model: Theatre, as: 'theatre' }],
              },
            ],
          },
          {
            model: Event,
            as: 'event',
          },
        ],
      });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      return res.json({ success: true, data: booking });
    } catch (error) { next(error); }
  }

  static async createEventBooking(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { event_id, tickets, offer_code } = req.body;
      const user_id = req.user.user_id;

      if (!tickets || !Array.isArray(tickets) || tickets.length === 0) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'At least one ticket type must be selected' });
      }

      // Check event exists
      const event = await Event.findOne({
        where: { event_id },
        transaction: t,
        lock: true,
      });

      if (!event) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Event not found' });
      }

      const total_tickets = tickets.reduce((sum, item) => sum + parseInt(item.quantity || 0, 10), 0);
      if (total_tickets <= 0 || total_tickets > 10) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Ticket quantity must be between 1 and 10' });
      }

      // Validate inventory with row lock on EventTicketType
      let subtotal = 0;
      const itemsToBook = [];

      for (const item of tickets) {
        const qty = parseInt(item.quantity || 0, 10);
        if (qty <= 0) continue;

        const ticketType = await EventTicketType.findOne({
          where: { ticket_type_id: item.ticket_type_id, event_id },
          transaction: t,
          lock: true,
        });

        if (!ticketType) {
          await t.rollback();
          return res.status(404).json({ success: false, message: `Ticket tier #${item.ticket_type_id} not found for this event` });
        }

        if (ticketType.available_quantity < qty) {
          await t.rollback();
          return res.status(409).json({
            success: false,
            message: `Only ${ticketType.available_quantity} ticket(s) remaining for ${ticketType.type_name}`,
          });
        }

        // Decrement available quantity
        await ticketType.decrement('available_quantity', { by: qty, transaction: t });

        const itemCost = parseFloat(ticketType.price) * qty;
        subtotal += itemCost;

        itemsToBook.push({
          ticket_type_id: ticketType.ticket_type_id,
          type_name: ticketType.type_name,
          quantity: qty,
          unit_price: ticketType.price,
        });
      }

      subtotal = parseFloat(subtotal.toFixed(2));
      const fees = parseFloat((subtotal * CONVENIENCE_FEE_PERCENT).toFixed(2));
      const taxes = parseFloat((fees * TAX_PERCENT).toFixed(2));

      // Apply promo offer if provided
      let discount = 0;
      if (offer_code) {
        const offer = await Offer.findOne({
          where: {
            promo_code: offer_code,
            is_active: true,
            valid_from: { [Op.lte]: new Date() },
            valid_until: { [Op.gte]: new Date() },
          },
          transaction: t,
        });
        if (offer) {
          if (offer.discount_type === 'PERCENTAGE') {
            discount = parseFloat(((subtotal * offer.discount_value) / 100).toFixed(2));
          } else {
            discount = parseFloat(offer.discount_value);
          }
          if (offer.max_discount) discount = Math.min(discount, parseFloat(offer.max_discount));
        }
      }

      const total_amount = parseFloat(Math.max(0, subtotal + fees + taxes - discount).toFixed(2));
      const booking_reference = `BK-EVT-${Date.now()}-${uuidv4().replace(/-/g, '').slice(0, 6).toUpperCase()}`;

      // Create Booking record
      const booking = await Booking.create({
        booking_reference,
        user_id,
        event_id,
        show_id: null,
        total_tickets,
        subtotal,
        fees,
        taxes,
        discount,
        total_amount,
        offer_code: offer_code || null,
        booking_status: 'SEATS_HELD',
      }, { transaction: t });

      // Create BookingItem records
      for (const item of itemsToBook) {
        await BookingItem.create({
          booking_id: booking.booking_id,
          event_ticket_type_id: item.ticket_type_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
        }, { transaction: t });
      }

      await t.commit();

      const holdExpiry = new Date(Date.now() + 10 * 60 * 1000);

      return res.status(201).json({
        success: true,
        message: 'Event booking created. Proceed to payment.',
        data: {
          booking_id: booking.booking_id,
          booking_reference,
          event_id,
          total_tickets,
          subtotal,
          fees,
          taxes,
          discount,
          total_amount,
          hold_expires_at: holdExpiry,
        },
      });
    } catch (error) {
      await t.rollback();
      const errno = error?.parent?.errno ?? error?.original?.errno ?? error?.errno;
      const pgCode = error?.parent?.code ?? error?.original?.code ?? error?.code;
      if (errno === 1213 || errno === 9007 || pgCode === '40P01' || pgCode === '40001' || pgCode === '55P03') {
        return res.status(409).json({
          success: false,
          message: 'One or more requested seats are no longer available',
        });
      }
      next(error);
    }
  }

  static async createBooking(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { show_id, seat_ids, offer_code } = req.body;
      const user_id = req.user.user_id;

      // 1. Verify show exists and is scheduled
      const show = await Show.findOne({
        where: { show_id, show_status: 'SCHEDULED' }, transaction: t, lock: true,
      });
      if (!show) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Show not available' });
      }

      // 2. Validate, lock, and check show seats (never substitute unavailable seats)
      const uniqueSeatIds = [...new Set((Array.isArray(seat_ids) ? seat_ids : []).map((id) => String(id).trim()).filter(Boolean))];
      if (uniqueSeatIds.length === 0) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'At least one seat must be selected' });
      }

      let showSeats = [];
      const isAllNumeric = uniqueSeatIds.every((id) => /^\d+$/.test(id));

      if (isAllNumeric) {
        const numIds = uniqueSeatIds.map(Number);
        showSeats = await ShowSeat.findAll({
          where: {
            show_id,
            show_seat_id: { [Op.in]: numIds },
            seat_status: 'AVAILABLE',
          },
          transaction: t,
          lock: true,
        });

        if (showSeats.length === 0) {
          showSeats = await ShowSeat.findAll({
            where: {
              show_id,
              seat_id: { [Op.in]: numIds },
              seat_status: 'AVAILABLE',
            },
            transaction: t,
            lock: true,
          });
        }
      } else {
        const candidateSeats = await ShowSeat.findAll({
          where: { show_id, seat_status: 'AVAILABLE' },
          include: [{ model: Seat, as: 'seat' }],
          transaction: t,
          lock: true,
        });

        showSeats = candidateSeats.filter((ss) => {
          if (!ss.seat) return false;
          const label = `${ss.seat.row_label}${ss.seat.seat_number}`;
          return (
            uniqueSeatIds.includes(label) ||
            uniqueSeatIds.includes(String(ss.seat_id)) ||
            uniqueSeatIds.includes(String(ss.show_seat_id))
          );
        });
      }

      if (showSeats.length !== uniqueSeatIds.length) {
        await t.rollback();
        return res.status(409).json({
          success: false,
          message: 'One or more requested seats are unavailable or do not belong to this show',
        });
      }

      // 3. Calculate price (server-side only)
      const subtotal = showSeats.reduce((sum, ss) => sum + parseFloat(ss.price), 0);
      const fees = parseFloat((subtotal * CONVENIENCE_FEE_PERCENT).toFixed(2));
      const taxes = parseFloat((fees * TAX_PERCENT).toFixed(2));

      // 4. Apply offer if provided
      let discount = 0;
      if (offer_code) {
        const offer = await Offer.findOne({
          where: {
            promo_code: offer_code,
            is_active: true,
            valid_from: { [Op.lte]: new Date() },
            valid_until: { [Op.gte]: new Date() },
          },
          transaction: t,
        });
        if (offer) {
          if (offer.discount_type === 'PERCENTAGE') {
            discount = parseFloat(((subtotal * offer.discount_value) / 100).toFixed(2));
          } else {
            discount = parseFloat(offer.discount_value);
          }
          if (offer.max_discount) discount = Math.min(discount, parseFloat(offer.max_discount));
        }
      }

      const total_amount = parseFloat((subtotal + fees + taxes - discount).toFixed(2));
      const booking_reference = `BK${Date.now()}${uuidv4().replace(/-/g, '').slice(0, 6).toUpperCase()}`;

      // 5. Create booking
      const booking = await Booking.create({
        booking_reference,
        user_id,
        show_id,
        total_tickets: seat_ids.length,
        subtotal,
        fees,
        taxes,
        discount,
        total_amount,
        offer_code: offer_code || null,
        booking_status: 'SEATS_HELD',
      }, { transaction: t });

      // 6. Mark seats as HELD + create hold records + booking items
      const holdExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min hold
      for (const ss of showSeats) {
        await ss.update({ seat_status: 'HELD' }, { transaction: t });
        await SeatHold.create({
          user_id,
          show_seat_id: ss.show_seat_id,
          booking_reference,
          expires_at: holdExpiry,
        }, { transaction: t });
        await BookingItem.create({
          booking_id: booking.booking_id,
          show_seat_id: ss.show_seat_id,
          quantity: 1,
          unit_price: ss.price,
        }, { transaction: t });
      }

      await t.commit();

      return res.status(201).json({
        success: true,
        message: 'Booking created. Proceed to payment.',
        data: {
          booking_id: booking.booking_id,
          booking_reference,
          subtotal,
          fees,
          taxes,
          discount,
          total_amount,
          hold_expires_at: holdExpiry,
        },
      });
    } catch (error) {
      await t.rollback();
      const errno = error?.parent?.errno ?? error?.original?.errno ?? error?.errno;
      const pgCode = error?.parent?.code ?? error?.original?.code ?? error?.code;
      if (errno === 1213 || errno === 9007 || pgCode === '40P01' || pgCode === '40001' || pgCode === '55P03') {
        return res.status(409).json({
          success: false,
          message: 'One or more requested seats are no longer available',
        });
      }
      next(error);
    }
  }

  static async cancelBooking(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findOne({
        where: { booking_id: req.params.id, user_id: req.user.user_id },
        transaction: t, lock: true,
      });
      if (!booking) { await t.rollback(); return res.status(404).json({ success: false, message: 'Booking not found' }); }
      if (!['CONFIRMED', 'SEATS_HELD', 'PAYMENT_PENDING'].includes(booking.booking_status)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Booking cannot be cancelled' });
      }

      // Release seats or tickets
      const items = await BookingItem.findAll({ where: { booking_id: booking.booking_id }, transaction: t });
      for (const item of items) {
        if (item.show_seat_id) {
          await ShowSeat.update({ seat_status: 'AVAILABLE' }, { where: { show_seat_id: item.show_seat_id }, transaction: t });
          await SeatHold.destroy({ where: { show_seat_id: item.show_seat_id }, transaction: t });
        } else if (item.event_ticket_type_id) {
          const ticketType = await EventTicketType.findByPk(item.event_ticket_type_id, { transaction: t, lock: true });
          if (ticketType) {
            await ticketType.increment('available_quantity', { by: item.quantity, transaction: t });
          }
        }
      }

      await booking.update({ booking_status: 'CANCELLED', cancelled_at: new Date() }, { transaction: t });

      // Reverse earned reward points once if previously awarded
      const earnedTxn = await RewardTransaction.findOne({
        where: { booking_id: booking.booking_id, type: 'EARNED' },
        transaction: t,
      });
      if (earnedTxn) {
        const alreadyReversed = await RewardTransaction.findOne({
          where: { booking_id: booking.booking_id, type: 'ADJUSTED' },
          transaction: t,
        });
        if (!alreadyReversed) {
          const reward = await Reward.findOne({ where: { user_id: booking.user_id }, transaction: t, lock: true });
          if (reward) {
            const nextPts = Math.max(0, Number(reward.balance_points) - Number(earnedTxn.points));
            await reward.update({ balance_points: nextPts }, { transaction: t });
          }
          await RewardTransaction.create(
            {
              user_id: booking.user_id,
              booking_id: booking.booking_id,
              points: -Math.abs(Number(earnedTxn.points)),
              type: 'ADJUSTED',
              description: `Points reversed for cancelled booking ${booking.booking_reference}`,
            },
            { transaction: t }
          );
        }
      }

      // Create cancellation notification
      await Notification.create(
        {
          user_id: booking.user_id,
          title: 'Booking Cancelled',
          body: `Your booking ${booking.booking_reference} has been cancelled.`,
          type: 'BOOKING',
          reference_id: booking.booking_reference,
          is_read: false,
        },
        { transaction: t }
      );

      // Restore redeemed gift card balance once if a DEBIT exists for this booking
      const gcDebit = await GiftCardTransaction.findOne({
        where: { booking_id: booking.booking_id, type: 'DEBIT' },
        transaction: t,
      });
      if (gcDebit && Number(gcDebit.amount) > 0) {
        const alreadyRefunded = await GiftCardTransaction.findOne({
          where: { booking_id: booking.booking_id, card_id: gcDebit.card_id, type: 'CREDIT' },
          transaction: t,
        });
        if (!alreadyRefunded) {
          const card = await GiftCard.findByPk(gcDebit.card_id, { transaction: t, lock: true });
          if (card && (!card.issued_to || Number(card.issued_to) === Number(booking.user_id))) {
            const refundAmount = parseFloat(Number(gcDebit.amount).toFixed(2));
            const restoredBalance = Math.max(0, parseFloat((Number(card.balance) + refundAmount).toFixed(2)));
            await card.update(
              { balance: restoredBalance, is_active: restoredBalance > 0 },
              { transaction: t }
            );
            await GiftCardTransaction.create(
              {
                card_id: card.card_id,
                booking_id: booking.booking_id,
                user_id: booking.user_id,
                amount: refundAmount,
                type: 'CREDIT',
                note: `Refund for cancelled booking ${booking.booking_reference}`,
              },
              { transaction: t }
            );
          }
        }
      }

      await t.commit();

      return res.json({ success: true, message: 'Booking cancelled successfully' });
    } catch (error) { await t.rollback(); next(error); }
  }
}

module.exports = BookingController;
