module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Payment', {
    payment_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    booking_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    gateway_order_id: { type: DataTypes.STRING(120), unique: true },
    gateway_payment_id: { type: DataTypes.STRING(120), unique: true },
    gateway_signature: { type: DataTypes.STRING(500) },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    currency: { type: DataTypes.STRING(10), defaultValue: 'INR' },
    payment_method: { type: DataTypes.STRING(40) },
    payment_status: {
      type: DataTypes.ENUM('CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'),
      defaultValue: 'CREATED', allowNull: false,
    },
  }, { tableName: 'payments' });
};
