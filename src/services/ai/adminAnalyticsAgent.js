const { Op } = require('sequelize');
const { Booking, Movie, Show, Screen, Theatre, Event, ShowSeat } = require('../../models');
const { generateWithFallback } = require('./aiProvider');

function buildDeterministicInsights(figures) {
  const insights = [];
  const recommendations = [];

  insights.push(
    `Confirmed revenue is ₹${figures.totalRevenue.toLocaleString('en-IN')} across ${figures.confirmedBookings} confirmed booking(s) (${figures.totalTickets} tickets sold).`
  );

  if (figures.topMovies.length > 0) {
    const top = figures.topMovies[0];
    insights.push(
      `Top performing movie is "${top.movie_name}" with ₹${top.revenue.toLocaleString('en-IN')} from ${top.ticketsSold} ticket(s).`
    );
  } else {
    insights.push('No confirmed movie ticket sales recorded in the selected window.');
  }

  if (figures.totalScheduledSeats > 0) {
    insights.push(
      `Current seat occupancy across scheduled shows is ${figures.seatOccupancyPercent}% (${figures.bookedSeats}/${figures.totalScheduledSeats} seats).`
    );
  }

  if (figures.cancellationRate > 20) {
    recommendations.push(
      `Cancellation rate is ${figures.cancellationRate}%; consider sending reminder notifications or reviewing peak-hour hold timeouts.`
    );
  } else {
    recommendations.push(
      `Cancellation rate is healthy at ${figures.cancellationRate}%; continue current booking hold and promo strategy.`
    );
  }

  if (figures.topTheatres.length > 0) {
    recommendations.push(
      `Focus prime-time show allocations at ${figures.topTheatres[0].theatre_name}, which leads theatre revenue.`
    );
  }

  return { insights, recommendations };
}

/**
 * Generate read-only analytics insights for authorized Admins.
 * Uses only aggregate database statistics; never exposes user PII or payment details.
 */
async function getAdminAnalyticsInsights(options = {}) {
  const days = Math.min(Math.max(Number(options.days) || 30, 1), 365);
  const since = new Date(Date.now() - days * 86400000);

  const [activeMovies, upcomingEvents, bookings, totalScheduledSeats, bookedSeats] = await Promise.all([
    Movie.count({ where: { movie_status: 'NOW_SHOWING' } }),
    Event.count({ where: { event_status: { [Op.in]: ['UPCOMING', 'ACTIVE'] } } }),
    Booking.findAll({
      where: { created_at: { [Op.gte]: since } },
      attributes: ['booking_status', 'total_amount', 'total_tickets', 'created_at'],
      include: [
        {
          model: Show,
          as: 'show',
          attributes: ['show_id'],
          include: [
            { model: Movie, as: 'movie', attributes: ['movie_id', 'movie_name', 'genre', 'language'] },
            {
              model: Screen,
              as: 'screen',
              attributes: ['screen_id'],
              include: [{ model: Theatre, as: 'theatre', attributes: ['theatre_id', 'theatre_name', 'city'] }],
            },
          ],
        },
      ],
    }),
    ShowSeat.count(),
    ShowSeat.count({ where: { seat_status: 'BOOKED' } }),
  ]);

  let totalRevenue = 0;
  let totalTickets = 0;
  let confirmedBookings = 0;
  let cancelledBookings = 0;
  const movieMap = {};
  const theatreMap = {};

  for (const b of bookings) {
    const status = b.booking_status;
    if (status === 'CONFIRMED') {
      const amt = Number(b.total_amount || 0);
      const tix = Number(b.total_tickets || 0);
      totalRevenue += amt;
      totalTickets += tix;
      confirmedBookings += 1;

      const movie = b.show?.movie;
      if (movie) {
        if (!movieMap[movie.movie_id]) {
          movieMap[movie.movie_id] = { movie_id: movie.movie_id, movie_name: movie.movie_name, ticketsSold: 0, revenue: 0 };
        }
        movieMap[movie.movie_id].ticketsSold += tix;
        movieMap[movie.movie_id].revenue = Number((movieMap[movie.movie_id].revenue + amt).toFixed(2));
      }

      const theatre = b.show?.screen?.theatre;
      if (theatre) {
        if (!theatreMap[theatre.theatre_id]) {
          theatreMap[theatre.theatre_id] = { theatre_id: theatre.theatre_id, theatre_name: theatre.theatre_name, city: theatre.city, ticketsSold: 0, revenue: 0 };
        }
        theatreMap[theatre.theatre_id].ticketsSold += tix;
        theatreMap[theatre.theatre_id].revenue = Number((theatreMap[theatre.theatre_id].revenue + amt).toFixed(2));
      }
    } else if (status === 'CANCELLED') {
      cancelledBookings += 1;
    }
  }

  const totalBookings = bookings.length;
  const cancellationRate = totalBookings > 0 ? Number(((cancelledBookings / totalBookings) * 100).toFixed(1)) : 0;
  const seatOccupancyPercent = totalScheduledSeats > 0 ? Number(((bookedSeats / totalScheduledSeats) * 100).toFixed(2)) : 0;

  const figures = {
    windowDays: days,
    activeMovies,
    upcomingEvents,
    totalBookings,
    confirmedBookings,
    cancelledBookings,
    cancellationRate,
    totalTickets,
    totalRevenue: Number(totalRevenue.toFixed(2)),
    avgBookingValue: confirmedBookings > 0 ? Number((totalRevenue / confirmedBookings).toFixed(2)) : 0,
    totalScheduledSeats,
    bookedSeats,
    seatOccupancyPercent,
    topMovies: Object.values(movieMap).sort((a, b) => b.revenue - a.revenue).slice(0, 3),
    topTheatres: Object.values(theatreMap).sort((a, b) => b.revenue - a.revenue).slice(0, 3),
  };

  const deterministic = buildDeterministicInsights(figures);

  const aiResult = await generateWithFallback({
    systemPrompt:
      'You are CineBook Admin Analytics Agent. Summarize ONLY the provided aggregate figures. Never invent numbers. Return JSON: {"insights":string[],"recommendations":string[]}',
    userPrompt: JSON.stringify({
      question: options.question || 'Summarize booking, revenue, movie, theatre, and occupancy performance.',
      figures,
    }),
    jsonMode: true,
    fallbackFn: () => ({
      text: JSON.stringify(deterministic),
      data: deterministic,
    }),
  });

  if (aiResult.aiGenerated && aiResult.text) {
    try {
      const parsed = JSON.parse(aiResult.text);
      const insights = Array.isArray(parsed?.insights) ? parsed.insights.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5) : [];
      const recommendations = Array.isArray(parsed?.recommendations) ? parsed.recommendations.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5) : [];
      if (insights.length > 0) {
        return {
          figures,
          insights,
          recommendations: recommendations.length > 0 ? recommendations : deterministic.recommendations,
          aiGenerated: true,
          usedFallback: false,
          provider: aiResult.provider,
        };
      }
    } catch {
      // Fall through to deterministic insights
    }
  }

  return {
    figures,
    insights: deterministic.insights,
    recommendations: deterministic.recommendations,
    aiGenerated: false,
    usedFallback: true,
    provider: 'deterministic',
  };
}

module.exports = { getAdminAnalyticsInsights, buildDeterministicInsights };
