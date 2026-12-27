module.exports = (sequelize, DataTypes) => {
  return sequelize.define('ShowSeat', {
    show_seat_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    show_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    seat_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    seat_status: {
      type: DataTypes.ENUM('AVAILABLE', 'HELD', 'BOOKED', 'UNAVAILABLE'),
      defaultValue: 'AVAILABLE', allowNull: false,
    },
  }, {
    tableName: 'show_seats',
    indexes: [{ unique: true, fields: ['show_id', 'seat_id'] }],
  });
};
