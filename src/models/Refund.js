module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Refund', {
    refund_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    booking_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    payment_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    gateway_refund_id: { type: DataTypes.STRING(120) },
    refund_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    refund_status: {
      type: DataTypes.ENUM('REQUESTED', 'PENDING', 'COMPLETED', 'FAILED'),
      defaultValue: 'REQUESTED', allowNull: false,
    },
    reason: { type: DataTypes.STRING(500) },
  }, { tableName: 'refunds' });
};
