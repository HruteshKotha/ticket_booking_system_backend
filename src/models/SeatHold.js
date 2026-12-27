module.exports = (sequelize, DataTypes) => {
  return sequelize.define('SeatHold', {
    hold_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    show_seat_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    booking_reference: { type: DataTypes.STRING(40) },
    expires_at: { type: DataTypes.DATE, allowNull: false },
  }, { tableName: 'seat_holds' });
};
