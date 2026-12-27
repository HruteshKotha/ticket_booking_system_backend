module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Booking', {
    booking_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    booking_reference: { type: DataTypes.STRING(40), allowNull: false, unique: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    show_id: { type: DataTypes.BIGINT.UNSIGNED },
    event_id: { type: DataTypes.BIGINT.UNSIGNED },
    total_tickets: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    subtotal: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    fees: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0, allowNull: false },
    taxes: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0, allowNull: false },
    discount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0, allowNull: false },
    total_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    offer_code: { type: DataTypes.STRING(50) },
    booking_status: {
      type: DataTypes.ENUM('INITIATED', 'SEATS_HELD', 'PAYMENT_PENDING', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED'),
      defaultValue: 'INITIATED', allowNull: false,
    },
    qr_data: { type: DataTypes.TEXT },
    cancelled_at: { type: DataTypes.DATE },
    cancellation_reason: { type: DataTypes.STRING(500) },
  }, { tableName: 'bookings' });
};
