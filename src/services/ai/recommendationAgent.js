const { Op } = require('sequelize');
const { Movie, UserPreference, Wishlist, Booking, Show } = require('../../models');
const { generateWithFallback } = require('./aiProvider');

function parseTokens(str) {
  return String(str || '')
    .split(/[,/|]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function scoreMoviesDeterministically(movies, { preferredLanguage, wishlistMovieIds, bookedGenres, bookedLanguages, bookedMovieIds, filterGenre, filterLanguage }) {
  return movies
    .map((movie) => {
      const m = movie.toJSON();
      const movieGenres = parseTokens(m.genre);
      const movieLang = (m.language || '').trim().toLowerCase();
      let score = Number(m.rating || 0) * 10;
      const reasons = [];

      if (preferredLanguage && movieLang === preferredLanguage) {
        score += 25;
        reasons.push(`Matches your preferred language (${m.language})`);
      }
      if (filterLanguage && movieLang === filterLanguage.toLowerCase()) {
        score += 20;
      }
      if (filterGenre && movieGenres.some((g) => g.includes(filterGenre.toLowerCase()))) {
        score += 20;
        reasons.push(`Matches ${filterGenre} filter`);
      }

      const matchedGenres = movieGenres.filter((g) => bookedGenres.has(g));
      if (matchedGenres.length > 0) {
        score += matchedGenres.length * 15;
        reasons.push(`Based on your interest in ${matchedGenres.slice(0, 2).join(', ')}`);
      }
      if (bookedLanguages.has(movieLang) && (!preferredLanguage || movieLang !== preferredLanguage)) {
        score += 10;
        reasons.push(`In ${m.language} like your past bookings`);
      }
      if (wishlistMovieIds.has(Number(m.movie_id))) {
        score += 12;
        reasons.push('Saved in your wishlist');
      }
      if (m.movie_status === 'NOW_SHOWING') {
        score += 8;
      }
      if (bookedMovieIds.has(Number(m.movie_id))) {
        score -= 5;
      }

      if (reasons.length === 0) {
        reasons.push(
          m.rating
            ? `Top-rated ${m.language} ${m.genre ? m.genre.split(',')[0].trim() : 'pick'} (★ ${m.rating})`
            : `Popular ${m.language} release`
        );
      }

      return {
        movie_id: m.movie_id,
        movie_name: m.movie_name,
        language: m.language,
        genre: m.genre,
        rating: m.rating,
        poster_url: m.poster_url,
        movie_status: m.movie_status,
        score: Math.round(score * 10) / 10,
        reason: reasons[0],
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Generate personalized movie recommendations scoped strictly to authenticated userId.
 * Never invents movies and never writes to the database.
 */
async function getMovieRecommendations(userId, options = {}) {
  const limit = Math.min(Math.max(Number(options.limit) || 5, 1), 10);
  const filterGenre = options.genre ? String(options.genre).trim() : '';
  const filterLanguage = options.language ? String(options.language).trim() : '';
  const userQuery = options.message || options.query || '';

  const [pref, wishlistItems, pastBookings, movies] = await Promise.all([
    UserPreference.findOne({ where: { user_id: userId } }),
    Wishlist.findAll({ where: { user_id: userId, item_type: 'MOVIE' } }),
    Booking.findAll({
      where: { user_id: userId, show_id: { [Op.ne]: null }, booking_status: 'CONFIRMED' },
      include: [{ model: Show, as: 'show', include: [{ model: Movie, as: 'movie' }] }],
      limit: 20,
      order: [['created_at', 'DESC']],
    }),
    Movie.findAll({
      where: { movie_status: { [Op.in]: ['NOW_SHOWING', 'UPCOMING'] } },
      order: [['rating', 'DESC']],
      limit: 25,
    }),
  ]);

  if (movies.length === 0) {
    return {
      recommendations: [],
      aiGenerated: false,
      usedFallback: true,
      provider: 'deterministic',
    };
  }

  const preferredLanguage = (pref?.preferred_language || '').trim().toLowerCase();
  const wishlistMovieIds = new Set(wishlistItems.map((w) => Number(w.item_id)));
  const bookedGenres = new Set();
  const bookedLanguages = new Set();
  const bookedMovieIds = new Set();

  for (const b of pastBookings) {
    const m = b.show?.movie;
    if (!m) continue;
    bookedMovieIds.add(Number(m.movie_id));
    if (m.language) bookedLanguages.add(m.language.trim().toLowerCase());
    parseTokens(m.genre).forEach((g) => bookedGenres.add(g));
  }

  const scored = scoreMoviesDeterministically(movies, {
    preferredLanguage,
    wishlistMovieIds,
    bookedGenres,
    bookedLanguages,
    bookedMovieIds,
    filterGenre,
    filterLanguage,
  });

  const topDeterministic = scored.slice(0, limit);
  const validMovieMap = new Map(topDeterministic.map((m) => [Number(m.movie_id), m]));

  const catalogSummary = topDeterministic.map((m) => ({
    movie_id: m.movie_id,
    movie_name: m.movie_name,
    language: m.language,
    genre: m.genre,
    rating: m.rating,
    score: m.score,
    default_reason: m.reason,
  }));

  const aiResult = await generateWithFallback({
    systemPrompt:
      'You are CineBook Movie Recommendation Agent. Rank and explain ONLY the provided movie_ids. Never invent movie_ids or titles. Return JSON: {"items":[{"movie_id":number,"reason":string}]}',
    userPrompt: JSON.stringify({
      preferred_language: preferredLanguage || null,
      liked_genres: [...bookedGenres],
      query: userQuery || null,
      movies: catalogSummary,
    }),
    jsonMode: true,
    fallbackFn: () => ({
      text: JSON.stringify({ items: topDeterministic.map((m) => ({ movie_id: m.movie_id, reason: m.reason })) }),
      data: topDeterministic,
    }),
  });

  if (aiResult.aiGenerated && aiResult.text) {
    try {
      const parsed = JSON.parse(aiResult.text);
      const aiItems = Array.isArray(parsed?.items) ? parsed.items : [];
      const merged = [];
      const seen = new Set();

      for (const item of aiItems) {
        const id = Number(item?.movie_id);
        const realMovie = validMovieMap.get(id);
        if (realMovie && !seen.has(id)) {
          seen.add(id);
          merged.push({
            ...realMovie,
            reason: typeof item.reason === 'string' && item.reason.trim() ? item.reason.trim().slice(0, 180) : realMovie.reason,
          });
        }
      }

      // Fill any remaining slots from deterministic ranking
      for (const m of topDeterministic) {
        if (!seen.has(Number(m.movie_id)) && merged.length < limit) {
          seen.add(Number(m.movie_id));
          merged.push(m);
        }
      }

      if (merged.length > 0) {
        return {
          recommendations: merged.slice(0, limit),
          aiGenerated: true,
          usedFallback: false,
          provider: aiResult.provider,
        };
      }
    } catch {
      // Fall through to deterministic result if LLM returned malformed JSON
    }
  }

  return {
    recommendations: topDeterministic,
    aiGenerated: false,
    usedFallback: true,
    provider: 'deterministic',
  };
}

module.exports = { getMovieRecommendations, scoreMoviesDeterministically };
