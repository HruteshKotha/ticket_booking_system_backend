module.exports = (sequelize, DataTypes) => sequelize.define('UserPreference', {
  pref_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
  preferred_city: { type: DataTypes.STRING(100) },
  preferred_language: { type: DataTypes.STRING(50) },
  notify_booking: { type: DataTypes.BOOLEAN, defaultValue: true },
  notify_offers: { type: DataTypes.BOOLEAN, defaultValue: true },
  notify_reminders: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'user_preferences' });
