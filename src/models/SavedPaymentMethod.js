module.exports = (sequelize, DataTypes) => sequelize.define('SavedPaymentMethod', {
  method_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  method_type: { type: DataTypes.ENUM('CARD', 'UPI', 'NETBANKING', 'WALLET'), allowNull: false },
  display_name: { type: DataTypes.STRING(200), allowNull: false },
  gateway_token: { type: DataTypes.STRING(500), allowNull: false },
  is_default: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
  expires_at: { type: DataTypes.DATEONLY },
}, { tableName: 'saved_payment_methods' });
