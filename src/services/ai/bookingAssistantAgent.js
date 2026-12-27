const { Op } = require('sequelize');
const { Movie, Show, Screen, Theatre, ShowSeat } = require('../../models');
const { generateWithFallback } = require('./aiProvider');

const KNOWN_CITIES = ['mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai'];
const KNOWN_LANGUAGES = ['hindi', 'telugu', 'english', 'tamil', 'malayalam', 'kannada'];
const KNOWN_GENRES = ['action', 'sci-fi', 'horror', 'comedy', 'drama', 'thriller', 'romance'];

function toLocalDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIntentDeterministically(message, movies = []) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  let movieQuery = null;
  for (const m of movies) {
    const name = String(m.movie_name || '').toLowerCase();
    const firstWord = name.split(/[:\s]+/)[0];
    if (name && (lower.includes(name) || (firstWord.length >= 4 && lower.includes(firstWord)))) {
      movieQuery = m.movie_name;
      break;
    }
  }

  const language = KNOWN_LANGUAGES.find((l) => lower.includes(l)) || null;
  const genre = KNOWN_GENRES.find((g) => lower.includes(g)) || null;
  const city = KNOWN_CITIES.find((c) => lower.includes(c)) || null;

  if (!movieQuery && !language && !genre) {
    const forMatch = text.match(/\bfor\s+([A-Za-z0-9][A-Za-z0-9\s:'-]{2,40}?)(?=\s+(?:on|in|at|today|tomorrow|tonight|morning|afternoon|evening|night|\d{4}-\d{2}-\d{2})|$)/i);
    if (forMatch && !/\b(?:seat|seats|ticket|tickets|me|us|movies|shows)\b/i.test(forMatch[1])) {
      movieQuery = forMatch[1].trim();
    }
  }

  let date = null;
  const explicitDate = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (explicitDate) {
    date = explicitDate[1];
  } else if (lower.includes('tomorrow')) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    date = toLocalDateStr(d);
  } else if (lower.includes('today') || lower.includes('tonight')) {
    date = toLocalDateStr(new Date());
  }

  let timePreference = null;
  if (lower.includes('morning')) timePreference = 'morning';
  else if (lower.includes('afternoon')) timePreference = 'afternoon';
  else if (lower.includes('evening')) timePreference = 'evening';
  else if (lower.includes('night') || lower.includes('late')) timePreference = 'night';

  const seatMatch = lower.match(/\b(\d+)\s*(?:seat|seats|ticket|tickets)\b/);
  const seatCount = seatMatch ? Math.min(Math.max(Number(seatMatch[1]), 1), 10) : 1;

  return { movieQuery, language, genre, city, date, timePreference, seatCount };
}

function matchesTimePreference(dateObj, pref) {
  if (!pref) return true;
  const h = dateObj.getHours();
  if (pref === 'morning') return h >= 6 && h < 12;
  if (pref === 'afternoon') return h >= 12 && h < 17;
  if (pref === 'evening') return h >= 17 && h < 21;
  if (pref === 'night') return h >= 21 || h < 4;
  return true;
}

/**
 * Personal Booking Assistant — extracts validated intent, queries real MySQL
 * movies/shows/seats, and returns navigation payloads without mutating DB state.
 */
async function handleBookingAssistant(userId, message) {
  const allActiveMovies = await Movie.findAll({
    where: { movie_status: { [Op.in]: ['NOW_SHOWING', 'UPCOMING'] } },
    order: [['rating', 'DESC']],
  });

  const detIntent = parseIntentDeterministically(message, allActiveMovies);

  const aiIntentRes = await generateWithFallback({
    systemPrompt:
      'Extract movie booking search intent as JSON: {"movieQuery":string|null,"language":string|null,"genre":string|null,"city":string|null,"date":"YYYY-MM-DD"|null,"timePreference":"morning"|"afternoon"|"evening"|"night"|null,"seatCount":number}. Use null if unspecified.',
    userPrompt: JSON.stringify({
      request: message,
      today: toLocalDateStr(new Date()),
      availableMovies: allActiveMovies.map((m) => m.movie_name),
    }),
    jsonMode: true,
    fallbackFn: () => ({ text: JSON.stringify(detIntent), data: detIntent }),
  });

  let intent = { ...detIntent };
  if (aiIntentRes.aiGenerated && aiIntentRes.text) {
    try {
      const parsed = JSON.parse(aiIntentRes.text);
      intent = {
        movieQuery: typeof parsed.movieQuery === 'string' && parsed.movieQuery.trim() ? parsed.movieQuery.trim() : detIntent.movieQuery,
        language: typeof parsed.language === 'string' && parsed.language.trim() ? parsed.language.trim() : detIntent.language,
        genre: typeof parsed.genre === 'string' && parsed.genre.trim() ? parsed.genre.trim() : detIntent.genre,
        city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city.trim() : detIntent.city,
        date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || '')) ? parsed.date : detIntent.date,
        timePreference: ['morning', 'afternoon', 'evening', 'night'].includes(parsed.timePreference) ? parsed.timePreference : detIntent.timePreference,
        seatCount: Math.min(Math.max(Number(parsed.seatCount) || detIntent.seatCount || 1, 1), 10),
      };
    } catch {
      // Keep deterministic intent
    }
  }

  // Filter real movies matching intent
  let matchedMovies = allActiveMovies.filter((m) => {
    if (intent.movieQuery && !m.movie_name.toLowerCase().includes(intent.movieQuery.toLowerCase())) {
      return false;
    }
    if (intent.language && !String(m.language || '').toLowerCase().includes(intent.language.toLowerCase())) {
      return false;
    }
    if (intent.genre && !String(m.genre || '').toLowerCase().includes(intent.genre.toLowerCase())) {
      return false;
    }
    return true;
  });

  // Build showtime query across matched movies
  const movieIds = matchedMovies.map((m) => m.movie_id);
  let showResults = [];

  if (movieIds.length > 0) {
    const whereShow = {
      movie_id: { [Op.in]: movieIds },
      show_status: 'SCHEDULED',
    };

    if (intent.date) {
      const [y, mo, d] = intent.date.split('-').map(Number);
      whereShow.starts_at = {
        [Op.between]: [new Date(y, mo - 1, d, 0, 0, 0, 0), new Date(y, mo - 1, d, 23, 59, 59, 999)],
      };
    } else {
      whereShow.starts_at = { [Op.gte]: new Date(Date.now() - 30 * 60 * 1000) };
    }

    const shows = await Show.findAll({
      where: whereShow,
      include: [
        { model: Movie, as: 'movie', attributes: ['movie_id', 'movie_name', 'language', 'genre', 'rating'] },
        {
          model: Screen,
          as: 'screen',
          attributes: ['screen_id', 'screen_name', 'screen_type'],
          include: [
            {
              model: Theatre,
              as: 'theatre',
              attributes: ['theatre_id', 'theatre_name', 'city'],
              ...(intent.city ? { where: { city: { [Op.iLike]: `%${intent.city}%` } } } : {}),
            },
          ],
        },
      ],
      order: [['starts_at', 'ASC']],
      limit: 20,
    });

    const filteredShows = shows
      .filter((s) => s.screen?.theatre && matchesTimePreference(new Date(s.starts_at), intent.timePreference))
      .slice(0, 6);

    for (const s of filteredShows) {
      const availableSeats = await ShowSeat.count({
        where: { show_id: s.show_id, seat_status: 'AVAILABLE' },
      });
      if (availableSeats < intent.seatCount) continue;

      const startDt = new Date(s.starts_at);
      const showTime = startDt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
      const showDate = toLocalDateStr(startDt);

      showResults.push({
        show_id: s.show_id,
        movie_id: s.movie_id,
        movie_name: s.movie?.movie_name,
        theatre_id: s.screen.theatre.theatre_id,
        theatre_name: s.screen.theatre.theatre_name,
        city: s.screen.theatre.city,
        screen_name: s.screen.screen_name,
        format: s.format || s.screen.screen_type || '2D',
        show_date: showDate,
        show_time: showTime,
        available_seats: availableSeats,
        navigation: {
          pathname: `/seats/${s.show_id}`,
          params: {
            showId: String(s.show_id),
            movieName: s.movie?.movie_name || '',
            theatreName: s.screen.theatre.theatre_name || '',
            showTime,
            format: s.format || s.screen.screen_type || '2D',
          },
        },
      });
    }
  }

  const movieCards = matchedMovies.slice(0, 5).map((m) => ({
    movie_id: m.movie_id,
    movie_name: m.movie_name,
    language: m.language,
    genre: m.genre,
    rating: m.rating,
    navigation: {
      movieDetail: { pathname: `/movies/${m.movie_id}` },
      theatres: { pathname: '/theatres', params: { movieId: String(m.movie_id), movieName: m.movie_name } },
    },
  }));

  let reply;
  if (showResults.length > 0) {
    reply = `Found ${showResults.length} matching show(s) with at least ${intent.seatCount} available seat(s). Tap any showtime below to open Seat Selection.`;
  } else if (movieCards.length > 0) {
    reply = `Found ${movieCards.length} matching movie(s), but no scheduled showtimes matched that exact date/time filter. Tap a movie to view all available dates.`;
  } else {
    reply = 'No movies or scheduled showtimes matched your request. Try another movie title, genre, language, or date.';
  }

  return {
    reply,
    intent,
    movies: movieCards,
    shows: showResults,
    aiGenerated: aiIntentRes.aiGenerated,
    usedFallback: aiIntentRes.usedFallback,
    provider: aiIntentRes.provider,
  };
}

module.exports = { handleBookingAssistant, parseIntentDeterministically };
