'use strict';
const { Sequelize, DataTypes } = require('sequelize');
const dbConfig = require('../config/database');

const env = process.env.NODE_ENV || 'development';
const config = dbConfig[env];

const commonOptions = {
  dialect: config.dialect,
  logging: config.logging,
  define: config.define,
  dialectOptions: config.dialectOptions,
  ...(config.pool ? { pool: config.pool } : {}),
};

const sequelize = config.url
  ? new Sequelize(config.url, commonOptions)
  : new Sequelize(config.database, config.username, config.password, {
      host: config.host,
      port: config.port,
      ...commonOptions,
    });

// ─── Import Models ─────────────────────────────────────────────────────────────
const User           = require('./User')(sequelize, DataTypes);
const UserProfile    = require('./UserProfile')(sequelize, DataTypes);
const UserSession    = require('./UserSession')(sequelize, DataTypes);
const Location       = require('./Location')(sequelize, DataTypes);
const Theatre        = require('./Theatre')(sequelize, DataTypes);
const Screen         = require('./Screen')(sequelize, DataTypes);
const Seat           = require('./Seat')(sequelize, DataTypes);
const Movie          = require('./Movie')(sequelize, DataTypes);
const MovieCast      = require('./MovieCast')(sequelize, DataTypes);
const Show           = require('./Show')(sequelize, DataTypes);
const ShowSeat       = require('./ShowSeat')(sequelize, DataTypes);
const SeatHold       = require('./SeatHold')(sequelize, DataTypes);
const Event          = require('./Event')(sequelize, DataTypes);
const EventTicketType = require('./EventTicketType')(sequelize, DataTypes);
const Booking        = require('./Booking')(sequelize, DataTypes);
const BookingItem    = require('./BookingItem')(sequelize, DataTypes);
const Payment        = require('./Payment')(sequelize, DataTypes);
const Refund         = require('./Refund')(sequelize, DataTypes);
const Wishlist       = require('./Wishlist')(sequelize, DataTypes);
const FavoriteVenue  = require('./FavoriteVenue')(sequelize, DataTypes);
const Reward         = require('./Reward')(sequelize, DataTypes);
const RewardTransaction = require('./RewardTransaction')(sequelize, DataTypes);
const Offer          = require('./Offer')(sequelize, DataTypes);
const GiftCard       = require('./GiftCard')(sequelize, DataTypes);
const GiftCardTransaction = require('./GiftCardTransaction')(sequelize, DataTypes);
const SavedPaymentMethod  = require('./SavedPaymentMethod')(sequelize, DataTypes);
const Notification   = require('./Notification')(sequelize, DataTypes);
const UserPreference = require('./UserPreference')(sequelize, DataTypes);

// ─── Associations ──────────────────────────────────────────────────────────────
// User
User.hasOne(UserProfile, { foreignKey: 'user_id', as: 'profile' });
User.hasMany(UserSession, { foreignKey: 'user_id', as: 'sessions' });
User.hasMany(Booking, { foreignKey: 'user_id', as: 'bookings' });
User.hasMany(Wishlist, { foreignKey: 'user_id', as: 'wishlists' });
User.hasMany(Notification, { foreignKey: 'user_id', as: 'notifications' });
User.hasMany(FavoriteVenue, { foreignKey: 'user_id', as: 'favoriteVenues' });
FavoriteVenue.belongsTo(Theatre, { foreignKey: 'theatre_id', as: 'theatre' });
GiftCard.hasMany(GiftCardTransaction, { foreignKey: 'card_id', as: 'transactions' });
GiftCardTransaction.belongsTo(GiftCard, { foreignKey: 'card_id', as: 'card' });
User.hasMany(SavedPaymentMethod, { foreignKey: 'user_id', as: 'paymentMethods' });
SavedPaymentMethod.belongsTo(User, { foreignKey: 'user_id' });
User.hasMany(RewardTransaction, { foreignKey: 'user_id', as: 'rewardTransactions' });
User.hasOne(Reward, { foreignKey: 'user_id', as: 'reward' });
User.hasOne(UserPreference, { foreignKey: 'user_id', as: 'preferences' });
UserProfile.belongsTo(User, { foreignKey: 'user_id' });

// Theatre > Screen > Seat
Theatre.hasMany(Screen, { foreignKey: 'theatre_id', as: 'screens' });
Screen.belongsTo(Theatre, { foreignKey: 'theatre_id', as: 'theatre' });
Screen.hasMany(Seat, { foreignKey: 'screen_id', as: 'seats' });
Screen.hasMany(Show, { foreignKey: 'screen_id', as: 'shows' });
Seat.belongsTo(Screen, { foreignKey: 'screen_id', as: 'screen' });

// Movie > Show > ShowSeat
Movie.hasMany(Show, { foreignKey: 'movie_id', as: 'shows' });
Movie.hasMany(MovieCast, { foreignKey: 'movie_id', as: 'cast' });
Show.belongsTo(Movie, { foreignKey: 'movie_id', as: 'movie' });
Show.belongsTo(Screen, { foreignKey: 'screen_id', as: 'screen' });
Show.hasMany(ShowSeat, { foreignKey: 'show_id', as: 'showSeats' });
ShowSeat.belongsTo(Show, { foreignKey: 'show_id', as: 'show' });
ShowSeat.belongsTo(Seat, { foreignKey: 'seat_id', as: 'seat' });
Seat.hasMany(ShowSeat, { foreignKey: 'seat_id', as: 'showSeats' });

// SeatHold
SeatHold.belongsTo(User, { foreignKey: 'user_id' });
SeatHold.belongsTo(ShowSeat, { foreignKey: 'show_seat_id' });
ShowSeat.hasMany(SeatHold, { foreignKey: 'show_seat_id', as: 'holds' });

// Event
Event.hasMany(EventTicketType, { foreignKey: 'event_id', as: 'ticketTypes' });
EventTicketType.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });
Event.hasMany(Booking, { foreignKey: 'event_id', as: 'bookings' });
Booking.belongsTo(Event, { foreignKey: 'event_id', as: 'event' });

// Booking > BookingItem, Payment, Refund
Booking.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Booking.belongsTo(Show, { foreignKey: 'show_id', as: 'show' });
Booking.hasMany(BookingItem, { foreignKey: 'booking_id', as: 'items' });
Booking.hasMany(Payment, { foreignKey: 'booking_id', as: 'payments' });
Booking.hasMany(Refund, { foreignKey: 'booking_id', as: 'refunds' });
BookingItem.belongsTo(Booking, { foreignKey: 'booking_id' });
BookingItem.belongsTo(ShowSeat, { foreignKey: 'show_seat_id', as: 'showSeat' });
BookingItem.belongsTo(EventTicketType, { foreignKey: 'event_ticket_type_id', as: 'ticketType' });
EventTicketType.hasMany(BookingItem, { foreignKey: 'event_ticket_type_id', as: 'items' });
Payment.belongsTo(Booking, { foreignKey: 'booking_id' });
Refund.belongsTo(Booking, { foreignKey: 'booking_id' });
Refund.belongsTo(Payment, { foreignKey: 'payment_id' });

const db = {
  sequelize, Sequelize,
  User, UserProfile, UserSession, Location,
  Theatre, Screen, Seat,
  Movie, MovieCast, Show, ShowSeat, SeatHold,
  Event, EventTicketType,
  Booking, BookingItem, Payment, Refund,
  Wishlist, FavoriteVenue, Reward, RewardTransaction,
  Offer, GiftCard, GiftCardTransaction, SavedPaymentMethod, Notification, UserPreference,
};

module.exports = db;
