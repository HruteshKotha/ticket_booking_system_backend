module.exports = (sequelize, DataTypes) => {
  return sequelize.define('BookingItem', {
    item_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    booking_id: { type: DataTypes.BIGINT, allowNull: false },
    show_seat_id: { type: DataTypes.BIGINT },
    event_ticket_type_id: { type: DataTypes.BIGINT },
    quantity: { type: DataTypes.SMALLINT, defaultValue: 1 },
    unit_price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  }, { tableName: 'booking_items' });
};
