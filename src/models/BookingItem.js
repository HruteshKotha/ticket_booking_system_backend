module.exports = (sequelize, DataTypes) => {
  return sequelize.define('BookingItem', {
    item_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    booking_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    show_seat_id: { type: DataTypes.BIGINT.UNSIGNED },
    event_ticket_type_id: { type: DataTypes.BIGINT.UNSIGNED },
    quantity: { type: DataTypes.SMALLINT.UNSIGNED, defaultValue: 1 },
    unit_price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  }, { tableName: 'booking_items' });
};
