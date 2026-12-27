require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { Op } = require('sequelize');
const { sequelize, Movie, Theatre, Screen, Seat, Show, ShowSeat } = require('../src/models');

const CATEGORY_PRICES = {
  SILVER: 150.0,
  GOLD: 200.0,
  PLATINUM: 300.0,
  RECLINER: 450.0,
};

// Two screens per active movie (across different theatres) with non-overlapping slots
const PRIMARY_SLOTS = [
  { hour: 9, minute: 0 },
  { hour: 13, minute: 0 },
  { hour: 17, minute: 0 },
  { hour: 21, minute: 0 },
];

const SECONDARY_SLOTS = [
  { hour: 10, minute: 30 },
  { hour: 14, minute: 30 },
  { hour: 18, minute: 30 },
  { hour: 22, minute: 15 },
];

const SCREEN_ASSIGNMENTS = {
  1: [
    { screenId: 1, slots: PRIMARY_SLOTS },
    { screenId: 6, slots: SECONDARY_SLOTS },
  ],
  2: [
    { screenId: 2, slots: PRIMARY_SLOTS },
    { screenId: 5, slots: SECONDARY_SLOTS },
  ],
  3: [
    { screenId: 4, slots: PRIMARY_SLOTS },
    { screenId: 7, slots: SECONDARY_SLOTS },
  ],
  4: [
    { screenId: 3, slots: PRIMARY_SLOTS },
    { screenId: 8, slots: SECONDARY_SLOTS },
  ],
};

async function ensureShowSeats(show, screenSeats, transaction) {
  const existing = await ShowSeat.findAll({
    where: { show_id: show.show_id },
    attributes: ['seat_id'],
    transaction,
  });
  const existingSet = new Set(existing.map((ss) => Number(ss.seat_id)));

  const toCreate = screenSeats
    .filter((seat) => !existingSet.has(Number(seat.seat_id)))
    .map((seat) => ({
      show_id: show.show_id,
      seat_id: seat.seat_id,
      price: CATEGORY_PRICES[seat.seat_category] || 150.0,
      seat_status: 'AVAILABLE',
    }));

  if (toCreate.length > 0) {
    await ShowSeat.bulkCreate(toCreate, { transaction });
  }
  return toCreate.length;
}

async function seedDemoSchedule() {
  const movies = await Movie.findAll({
    where: { movie_status: 'NOW_SHOWING' },
    order: [['movie_id', 'ASC']],
  });

  const screens = await Screen.findAll({
    include: [{ model: Theatre, as: 'theatre' }],
    order: [['screen_id', 'ASC']],
  });
  const screenMap = new Map(screens.map((sc) => [Number(sc.screen_id), sc]));

  const allSeats = await Seat.findAll({
    where: { is_active: true },
    order: [['screen_id', 'ASC'], ['row_label', 'ASC'], ['seat_number', 'ASC']],
  });
  const seatsByScreen = new Map();
  for (const seat of allSeats) {
    const sid = Number(seat.screen_id);
    if (!seatsByScreen.has(sid)) seatsByScreen.set(sid, []);
    seatsByScreen.get(sid).push(seat);
  }

  let showsCreated = 0;
  let showsReused = 0;
  let showsSkippedOverlap = 0;
  let seatsCreated = 0;
  const usedTheatres = new Set();
  const usedScreens = new Set();

  const today = new Date();
  const baseYear = today.getFullYear();
  const baseMonth = today.getMonth();
  const baseDay = today.getDate();

  for (const movie of movies) {
    const assignments = SCREEN_ASSIGNMENTS[Number(movie.movie_id)] || [];
    const durationMs = (Number(movie.duration_minutes) || 150) * 60 * 1000;

    for (const { screenId, slots } of assignments) {
      const screen = screenMap.get(screenId);
      if (!screen) continue;
      const screenSeats = seatsByScreen.get(screenId) || [];

      usedScreens.add(screenId);
      if (screen.theatre) usedTheatres.add(screen.theatre.theatre_id);

      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        for (const { hour, minute } of slots) {
          const startsAt = new Date(baseYear, baseMonth, baseDay + dayOffset, hour, minute, 0, 0);
          const endsAt = new Date(startsAt.getTime() + durationMs);

          const transaction = await sequelize.transaction();
          try {
            // Check exact match first for idempotency
            const exactShow = await Show.findOne({
              where: { screen_id: screenId, starts_at: startsAt },
              transaction,
            });

            if (exactShow) {
              const addedSeats = await ensureShowSeats(exactShow, screenSeats, transaction);
              seatsCreated += addedSeats;
              showsReused += 1;
              await transaction.commit();
              continue;
            }

            // Check overlap on the same screen (with 10-minute buffer)
            const bufferMs = 10 * 60 * 1000;
            const overlapping = await Show.findOne({
              where: {
                screen_id: screenId,
                show_status: { [Op.ne]: 'CANCELLED' },
                starts_at: { [Op.lt]: new Date(endsAt.getTime() + bufferMs) },
                ends_at: { [Op.gt]: new Date(startsAt.getTime() - bufferMs) },
              },
              transaction,
            });

            if (overlapping) {
              showsSkippedOverlap += 1;
              await transaction.commit();
              continue;
            }

            const newShow = await Show.create(
              {
                movie_id: movie.movie_id,
                screen_id: screenId,
                starts_at: startsAt,
                ends_at: endsAt,
                show_status: 'SCHEDULED',
                language: movie.language,
                format: screen.screen_type || '2D',
              },
              { transaction }
            );

            const addedSeats = await ensureShowSeats(newShow, screenSeats, transaction);
            seatsCreated += addedSeats;
            showsCreated += 1;
            await transaction.commit();
          } catch (err) {
            await transaction.rollback();
            throw err;
          }
        }
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        moviesScheduled: movies.length,
        theatresUsed: usedTheatres.size,
        screensUsed: usedScreens.size,
        showsCreated,
        showsReused,
        showsSkippedOverlap,
        seatsCreated,
      },
      null,
      2
    )
  );
}

seedDemoSchedule()
  .then(() => sequelize.close())
  .catch(async (err) => {
    console.error('Seed error:', err);
    await sequelize.close();
    process.exit(1);
  });
