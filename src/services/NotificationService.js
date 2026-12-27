const { Notification } = require('../models');

/**
 * Send booking confirmation notification to a user.
 * @param {number} userId
 * @param {Object} bookingDetails - { bookingReference, movieTitle, showDate, seats, totalAmount }
 * @returns {Promise<boolean>}
 */
const sendBookingConfirmation = async (userId, bookingDetails) => {
  try {
    const { bookingReference, movieTitle, showDate, seats, totalAmount } = bookingDetails;
    await Notification.create({
      user_id: userId,
      type: 'BOOKING',
      title: 'Booking Confirmed! 🎟',
      message: `Your booking for "${movieTitle}" on ${showDate} is confirmed. Reference: ${bookingReference}. Seats: ${Array.isArray(seats) ? seats.join(', ') : seats}. Amount paid: ₹${totalAmount}.`,
      data: JSON.stringify(bookingDetails),
      is_read: false,
    });
    return true;
  } catch (err) {
    console.error('[NotificationService] sendBookingConfirmation failed:', err.message);
    return false;
  }
};

/**
 * Notify user of a successful payment.
 * @param {number} userId
 * @param {string} bookingRef
 * @returns {Promise<boolean>}
 */
const sendPaymentSuccess = async (userId, bookingRef) => {
  try {
    await Notification.create({
      user_id: userId,
      type: 'PAYMENT',
      title: 'Payment Successful 💳',
      message: `Payment received for booking ${bookingRef}. Enjoy your show!`,
      data: JSON.stringify({ bookingRef }),
      is_read: false,
    });
    return true;
  } catch (err) {
    console.error('[NotificationService] sendPaymentSuccess failed:', err.message);
    return false;
  }
};

/**
 * Notify user about an offer.
 * @param {number} userId
 * @param {Object} offer - Offer record
 * @returns {Promise<boolean>}
 */
const sendOfferNotification = async (userId, offer) => {
  try {
    await Notification.create({
      user_id: userId,
      type: 'OFFER',
      title: `New Offer: ${offer.title || offer.code} 🏷`,
      message: offer.description || `Use code ${offer.code} to get a discount on your next booking.`,
      data: JSON.stringify({ offerId: offer.offer_id, code: offer.code }),
      is_read: false,
    });
    return true;
  } catch (err) {
    console.error('[NotificationService] sendOfferNotification failed:', err.message);
    return false;
  }
};

module.exports = { sendBookingConfirmation, sendPaymentSuccess, sendOfferNotification };
