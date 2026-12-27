const { Op } = require('sequelize');
const { ShowSeat, SeatHold } = require('../models');

const HOLD_DURATION_MINUTES = 10;

/**
 * Atomically hold seats for a user for 10 minutes.
 * Throws if any seat is already held or booked.
 *
 * @param {number}   userId
 * @param {number}   showId
 * @param {number[]} showSeatIds   - Array of show_seat_id values
 * @param {string}   [bookingReference]
 * @param {Object}   [transaction] - Sequelize transaction
 */
const holdSeats = async (userId, showId, showSeatIds, bookingReference, transaction) => {
  const expiresAt = new Date(Date.now() + HOLD_DURATION_MINUTES * 60 * 1000);

  // Fetch seats with a row-level lock to prevent race conditions
  const seats = await ShowSeat.findAll({
    where: {
      show_seat_id: { [Op.in]: showSeatIds },
      show_id: showId,
    },
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
    transaction,
  });

  if (seats.length !== showSeatIds.length) {
    throw new Error('One or more seats not found for this show.');
  }

  const unavailable = seats.filter((s) => s.seat_status !== 'AVAILABLE');
  if (unavailable.length > 0) {
    const ids = unavailable.map((s) => s.show_seat_id).join(', ');
    throw new Error(`Seats already held or booked: ${ids}`);
  }

  await ShowSeat.update(
    { seat_status: 'HELD' },
    {
      where: { show_seat_id: { [Op.in]: showSeatIds } },
      transaction,
    }
  );

  await Promise.all(
    showSeatIds.map((showSeatId) =>
      SeatHold.create(
        {
          user_id: userId,
          show_seat_id: showSeatId,
          booking_reference: bookingReference || null,
          expires_at: expiresAt,
        },
        { transaction }
      )
    )
  );

  return { expiresAt };
};

/**
 * Release all expired seat holds globally.
 * Cleans up seat_holds table and restores ShowSeat status to AVAILABLE.
 */
const releaseExpiredHolds = async () => {
  try {
    const expiredHolds = await SeatHold.findAll({
      where: {
        expires_at: { [Op.lt]: new Date() },
      },
    });

    if (expiredHolds.length > 0) {
      const showSeatIds = expiredHolds.map((h) => h.show_seat_id);
      await ShowSeat.update(
        { seat_status: 'AVAILABLE' },
        {
          where: {
            show_seat_id: { [Op.in]: showSeatIds },
            seat_status: 'HELD',
          },
        }
      );

      await SeatHold.destroy({
        where: {
          hold_id: { [Op.in]: expiredHolds.map((h) => h.hold_id) },
        },
      });

      console.log(`[SeatHoldService] Released ${expiredHolds.length} expired seat hold(s).`);
      return expiredHolds.length;
    }
    return 0;
  } catch (err) {
    console.error('[SeatHoldService] releaseExpiredHolds error:', err.message);
    return 0;
  }
};

/**
 * Release held seats on booking cancellation or payment failure.
 *
 * @param {string} bookingReference
 * @param {Object} [transaction]
 */
const releaseHolds = async (bookingReference, transaction) => {
  try {
    const holds = await SeatHold.findAll({
      where: { booking_reference: bookingReference },
      transaction,
    });

    if (holds.length > 0) {
      const showSeatIds = holds.map((h) => h.show_seat_id);
      await ShowSeat.update(
        { seat_status: 'AVAILABLE' },
        {
          where: { show_seat_id: { [Op.in]: showSeatIds } },
          transaction,
        }
      );

      await SeatHold.destroy({
        where: { booking_reference: bookingReference },
        transaction,
      });

      console.log(`[SeatHoldService] Released ${holds.length} seat(s) for booking ${bookingReference}.`);
      return holds.length;
    }
    return 0;
  } catch (err) {
    console.error('[SeatHoldService] releaseHolds error:', err.message);
    return 0;
  }
};

module.exports = { holdSeats, releaseExpiredHolds, releaseHolds, HOLD_DURATION_MINUTES };
