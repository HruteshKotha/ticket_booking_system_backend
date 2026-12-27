module.exports = (sequelize, DataTypes) => sequelize.define('Wishlist', {
  wishlist_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT, allowNull: false },
  item_type: { type: DataTypes.ENUM('MOVIE', 'EVENT', 'THEATRE'), allowNull: false },
  item_id: { type: DataTypes.BIGINT, allowNull: false },
}, { tableName: 'wishlists', indexes: [{ unique: true, fields: ['user_id', 'item_type', 'item_id'] }] });
