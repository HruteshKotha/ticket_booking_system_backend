module.exports = (sequelize, DataTypes) => sequelize.define('Offer', {
  offer_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  promo_code: { type: DataTypes.STRING(50), unique: true },
  discount_type: { type: DataTypes.ENUM('PERCENTAGE', 'FLAT'), allowNull: false },
  discount_value: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  max_discount: { type: DataTypes.DECIMAL(10, 2) },
  min_order_value: { type: DataTypes.DECIMAL(10, 2) },
  valid_from: { type: DataTypes.DATE },
  valid_until: { type: DataTypes.DATE },
  usage_limit: { type: DataTypes.INTEGER.UNSIGNED },
  times_used: { type: DataTypes.INTEGER.UNSIGNED, defaultValue: 0 },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
  description: { type: DataTypes.TEXT },
}, { tableName: 'offers' });
