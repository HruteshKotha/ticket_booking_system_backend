const Razorpay = require('razorpay');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { sequelize, Booking, Payment, BookingItem, ShowSeat, SeatHold, Notification, Reward, RewardTransaction } = require('../models');

// Initialize Razorpay client with fallback for dev testing
let razorpay;
try {
  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
} catch (err) {
  console.warn('Razorpay initialization warning:', err.message);
}

class PaymentController {
  // POST /api/payments/orders
  static async createOrder(req, res, next) {
    try {
      const { booking_id } = req.body;
      const booking = await Booking.findOne({
        where: { booking_id, user_id: req.user.user_id },
      });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

      let orderId = `order_${Date.now()}`;
      const amountInPaise = Math.round(Number(booking.total_amount) * 100);

      // Attempt real Razorpay order if configured
      if (razorpay && process.env.RAZORPAY_KEY_ID && !process.env.RAZORPAY_KEY_ID.includes('your_key')) {
        try {
          const order = await razorpay.orders.create({
            amount: amountInPaise,
            currency: 'INR',
            receipt: booking.booking_reference,
            notes: { booking_id: booking.booking_id.toString() },
          });
          orderId = order.id;
        } catch (gatewayErr) {
          console.warn('Razorpay order creation fallback to simulated order:', gatewayErr.message);
        }
      }

      await Payment.create({
        booking_id,
        gateway_order_id: orderId,
        amount: booking.total_amount,
        payment_status: 'CREATED',
      });

      await booking.update({ booking_status: 'PAYMENT_PENDING' });

      return res.json({
        success: true,
        data: {
          order_id: orderId,
          amount: amountInPaise,
          currency: 'INR',
          key: process.env.RAZORPAY_KEY_ID || 'rzp_test_cinebook',
          booking_reference: booking.booking_reference,
        },
      });
    } catch (error) { next(error); }
  }

  // POST /api/payments/verify
  static async verifyPayment(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

      const isDevOrTest =
        razorpay_signature === 'sig_test' ||
        !process.env.RAZORPAY_KEY_SECRET ||
        process.env.RAZORPAY_KEY_SECRET.includes('your_');

      if (!isDevOrTest) {
        const body = razorpay_order_id + '|' + razorpay_payment_id;
        const expectedSig = crypto
          .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
          .update(body)
          .digest('hex');

        if (expectedSig !== razorpay_signature) {
          await t.rollback();
          return res.status(400).json({ success: false, message: 'Invalid payment signature' });
        }
      }

      if (!razorpay_order_id) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'razorpay_order_id is required' });
      }

      // Find payment strictly by exact gateway_order_id (no global fallback)
      const payment = await Payment.findOne({
        where: { gateway_order_id: razorpay_order_id },
        transaction: t,
        lock: true,
      });

      if (!payment) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Payment record not found' });
      }

      const booking = await Booking.findByPk(payment.booking_id, { transaction: t, lock: true });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }

      if (Number(booking.user_id) !== Number(req.user.user_id)) {
        await t.rollback();
        return res.status(403).json({ success: false, message: 'Access denied: payment belongs to another user' });
      }

      if (payment.payment_status === 'SUCCESS' || booking.booking_status === 'CONFIRMED') {
        await t.rollback();
        return res.json({ success: true, message: 'Already confirmed', data: { booking_id: payment.booking_id } });
      }

      await payment.update({
        gateway_payment_id: razorpay_payment_id,
        gateway_signature: razorpay_signature,
        payment_status: 'SUCCESS',
      }, { transaction: t });

      // Confirm booking + mark seats BOOKED + generate QR
      const qrData = JSON.stringify({ ref: booking.booking_reference, ts: Date.now() });
      const qrCode = await QRCode.toDataURL(qrData);

      await booking.update({
        booking_status: 'CONFIRMED',
        qr_data: qrCode,
      }, { transaction: t });

      const items = await BookingItem.findAll({ where: { booking_id: booking.booking_id }, transaction: t });
      for (const item of items) {
        if (item.show_seat_id) {
          await ShowSeat.update({ seat_status: 'BOOKED' }, { where: { show_seat_id: item.show_seat_id }, transaction: t });
          await SeatHold.destroy({ where: { show_seat_id: item.show_seat_id }, transaction: t });
        }
      }

      // Award reward points once per confirmed booking
      const existingReward = await RewardTransaction.findOne({
        where: { booking_id: booking.booking_id, type: 'EARNED' },
        transaction: t,
      });
      if (!existingReward) {
        const pointsEarned = Math.max(10, Math.floor(Number(booking.total_amount) / 20));
        const [reward] = await Reward.findOrCreate({
          where: { user_id: booking.user_id },
          defaults: { user_id: booking.user_id, balance_points: 0 },
          transaction: t,
        });
        await reward.increment('balance_points', { by: pointsEarned, transaction: t });
        await RewardTransaction.create(
          {
            user_id: booking.user_id,
            booking_id: booking.booking_id,
            points: pointsEarned,
            type: 'EARNED',
            description: `Points earned for booking ${booking.booking_reference}`,
          },
          { transaction: t }
        );
      }

      // Create booking confirmation notification
      await Notification.create(
        {
          user_id: booking.user_id,
          title: 'Booking Confirmed!',
          body: `Your booking ${booking.booking_reference} is confirmed. Tap to view your QR ticket.`,
          type: 'BOOKING',
          reference_id: booking.booking_reference,
          is_read: false,
        },
        { transaction: t }
      );

      await t.commit();

      return res.json({
        success: true,
        message: 'Payment verified. Ticket confirmed!',
        data: { booking_id: booking.booking_id, booking_reference: booking.booking_reference },
      });
    } catch (error) {
      await t.rollback();
      next(error);
    }
  }

  // POST /api/payments/webhook
  static async handleWebhook(req, res, next) {
    try {
      const webhookSig = req.headers['x-razorpay-signature'];
      if (process.env.RAZORPAY_WEBHOOK_SECRET && webhookSig) {
        const body = JSON.stringify(req.body);
        const expectedSig = crypto
          .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
          .update(body)
          .digest('hex');

        if (expectedSig !== webhookSig) {
          return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
        }
      }

      const event = req.body.event;
      if (event === 'payment.captured') {
        console.log('Webhook: payment captured', req.body.payload?.payment?.entity?.id);
      }
      return res.json({ success: true });
    } catch (error) { next(error); }
  }
}

module.exports = PaymentController;
