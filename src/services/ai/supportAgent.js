const { Op } = require('sequelize');
const {
  Booking, Show, Movie, Screen, Theatre, Event,
  Offer, Reward, GiftCard,
} = require('../../models');
const { generateWithFallback } = require('./aiProvider');

const POLICY_SUMMARY = [
  'Cancellation Policy: Confirmed, held, or payment-pending bookings can be cancelled from My Bookings before the show. Cancelling releases seats, reverses earned reward points, and restores any redeemed gift card balance.',
  'QR Tickets: Confirmed bookings generate a digital QR ticket visible in My Bookings -> Ticket Details.',
  'Promo Codes & Gift Cards: Eligible promo codes and gift cards can be applied on the Booking Summary screen before payment.',
].join(' ');

function buildDeterministicSupportReply(message, ctx) {
  const q = String(message || '').toLowerCase();

  if (q.includes('cancel') || q.includes('refund')) {
    const latest = ctx.bookings[0];
    const bookingHint = latest
      ? ` Your latest booking ${latest.booking_reference} is currently ${latest.booking_status}.`
      : ' You currently have no bookings on your account.';
    return `${POLICY_SUMMARY}${bookingHint}`;
  }

  if (q.includes('reward') || q.includes('point')) {
    return `You currently have ${ctx.rewardPoints} reward point(s). Points are awarded automatically when a booking is confirmed and reversed if that booking is cancelled.`;
  }

  if (q.includes('gift')) {
    if (ctx.giftCards.length === 0) {
      return 'You do not have any gift cards issued to your account right now. You can issue or view gift cards under Profile -> Gift Cards.';
    }
    const list = ctx.giftCards
      .map((c) => `${c.card_code} (₹${Number(c.balance).toFixed(2)}, ${c.is_active ? 'ACTIVE' : 'INACTIVE'})`)
      .join(', ');
    return `Your gift cards: ${list}. You can apply an active gift card on the Booking Summary screen.`;
  }

  if (q.includes('offer') || q.includes('promo') || q.includes('discount')) {
    if (ctx.offers.length === 0) {
      return 'There are no active promo codes right now.';
    }
    const list = ctx.offers
      .map((o) => `${o.promo_code} (${o.description || o.discount_type})`)
      .join('; ');
    return `Active offers: ${list}.`;
  }

  if (q.includes('booking') || q.includes('ticket') || q.includes('qr') || q.includes('status')) {
    if (ctx.bookings.length === 0) {
      return 'You have no bookings yet. Browse movies or events to book your first ticket!';
    }
    const latest = ctx.bookings[0];
    const title = latest.movie_name || latest.event_name || 'Ticket';
    return `Your latest booking (${latest.booking_reference}) for ${title} is ${latest.booking_status} (Total: ₹${Number(latest.total_amount).toFixed(2)}). Confirmed bookings include a QR ticket in My Bookings.`;
  }

  return `I can help with your CineBook bookings, cancellations, QR tickets, offers (${ctx.offers.length} active), reward points (${ctx.rewardPoints} pts), and gift cards (${ctx.giftCards.length} on account). What would you like to check?`;
}

/**
 * Customer Support Agent — strictly read-only, scoped to verified req.user.user_id.
 */
async function handleSupportQuery(userId, message) {
  const now = new Date();
  const [bookings, reward, giftCards, offers] = await Promise.all([
    Booking.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      limit: 10,
      include: [
        {
          model: Show,
          as: 'show',
          attributes: ['show_id', 'starts_at'],
          include: [
            { model: Movie, as: 'movie', attributes: ['movie_name'] },
            { model: Screen, as: 'screen', attributes: ['screen_name'], include: [{ model: Theatre, as: 'theatre', attributes: ['theatre_name'] }] },
          ],
        },
        { model: Event, as: 'event', attributes: ['event_name'] },
      ],
    }),
    Reward.findOne({ where: { user_id: userId } }),
    GiftCard.findAll({
      where: { issued_to: userId },
      attributes: ['card_code', 'balance', 'is_active', 'expires_at'],
      order: [['created_at', 'DESC']],
      limit: 10,
    }),
    Offer.findAll({
      where: {
        is_active: true,
        [Op.and]: [
          { [Op.or]: [{ valid_from: null }, { valid_from: { [Op.lte]: now } }] },
          { [Op.or]: [{ valid_until: null }, { valid_until: { [Op.gte]: now } }] },
        ],
      },
      attributes: ['promo_code', 'discount_type', 'discount_value', 'min_order_value', 'description'],
      limit: 10,
    }),
  ]);

  const sanitizedContext = {
    bookings: bookings.map((b) => ({
      booking_reference: b.booking_reference,
      booking_status: b.booking_status,
      total_tickets: b.total_tickets,
      total_amount: Number(b.total_amount),
      has_qr: Boolean(b.qr_data),
      movie_name: b.show?.movie?.movie_name || null,
      theatre_name: b.show?.screen?.theatre?.theatre_name || null,
      starts_at: b.show?.starts_at || null,
      event_name: b.event?.event_name || null,
    })),
    rewardPoints: Number(reward?.balance_points || 0),
    giftCards: giftCards.map((c) => ({
      card_code: c.card_code,
      balance: Number(c.balance),
      is_active: Boolean(c.is_active),
      expires_at: c.expires_at,
    })),
    offers: offers.map((o) => ({
      promo_code: o.promo_code,
      discount_type: o.discount_type,
      discount_value: Number(o.discount_value),
      min_order_value: o.min_order_value ? Number(o.min_order_value) : null,
      description: o.description,
    })),
  };

  const deterministicReply = buildDeterministicSupportReply(message, sanitizedContext);

  const aiResult = await generateWithFallback({
    systemPrompt:
      'You are CineBook Customer Support Agent. Answer ONLY using the provided user records and CineBook policies. Never invent bookings, refunds, or codes. Never claim to execute cancellations or payments. If info is missing, say so clearly.',
    userPrompt: JSON.stringify({
      question: message,
      policy: POLICY_SUMMARY,
      userRecords: sanitizedContext,
    }),
    fallbackFn: () => ({ text: deterministicReply }),
  });

  return {
    reply: aiResult.text || deterministicReply,
    aiGenerated: aiResult.aiGenerated,
    usedFallback: aiResult.usedFallback,
    provider: aiResult.provider,
    contextSummary: {
      bookingCount: sanitizedContext.bookings.length,
      rewardPoints: sanitizedContext.rewardPoints,
      activeGiftCards: sanitizedContext.giftCards.filter((c) => c.is_active).length,
      activeOffersCount: sanitizedContext.offers.length,
    },
  };
}

module.exports = { handleSupportQuery, buildDeterministicSupportReply };
