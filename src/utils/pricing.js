/**
 * Pricing calculation utility for CineBook
 */

const CONVENIENCE_FEE_PERCENT = 0.03; // 3%
const GST_ON_FEE = 0.18;              // 18% GST applied on the convenience fee

/**
 * Validate an offer code and return the discount amount.
 * @param {Object|null} offer  - Offer record from DB (null if no offer)
 * @param {number}      subtotal
 * @returns {number} discount amount
 */
const validateOffer = (offer, subtotal) => {
  if (!offer) return 0;

  const now = new Date();
  if (offer.valid_from && new Date(offer.valid_from) > now) return 0;
  if (offer.valid_until && new Date(offer.valid_until) < now) return 0;
  
  const minOrder = offer.min_order_value || offer.min_booking_amount;
  if (minOrder && subtotal < Number(minOrder)) return 0;

  if (offer.discount_type === 'PERCENTAGE') {
    const rawDiscount = subtotal * (Number(offer.discount_value) / 100);
    const maxDiscount = (offer.max_discount !== undefined ? offer.max_discount : offer.max_discount_amount);
    return maxDiscount ? Math.min(rawDiscount, Number(maxDiscount)) : rawDiscount;
  }

  if (offer.discount_type === 'FLAT') {
    return Math.min(Number(offer.discount_value), subtotal);
  }

  return 0;
};

/**
 * Calculate the full price breakdown for a booking.
 *
 * @param {Array}       showSeats - Array of showSeat records, each with { price }
 * @param {Object|null} offer     - Offer record or null
 * @returns {{ subtotal: number, fees: number, taxes: number, discount: number, total: number }}
 */
const calculateBookingPrice = (showSeats, offer = null) => {
  const subtotal = showSeats.reduce((sum, s) => sum + Number(s.price || 0), 0);
  const discount = validateOffer(offer, subtotal);
  const discountedSubtotal = Math.max(0, subtotal - discount);

  const fees   = parseFloat((discountedSubtotal * CONVENIENCE_FEE_PERCENT).toFixed(2));
  const taxes  = parseFloat((fees * GST_ON_FEE).toFixed(2));
  const total  = parseFloat((discountedSubtotal + fees + taxes).toFixed(2));

  return {
    subtotal:  parseFloat(subtotal.toFixed(2)),
    discount:  parseFloat(discount.toFixed(2)),
    fees,
    taxes,
    total,
  };
};

module.exports = { calculateBookingPrice, validateOffer, CONVENIENCE_FEE_PERCENT, GST_ON_FEE };
