module.exports = (sequelize, DataTypes) => sequelize.define('FavoriteVenue', {
  fav_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  theatre_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
}, { tableName: 'favorite_venues', indexes: [{ unique: true, fields: ['user_id', 'theatre_id'] }] });
