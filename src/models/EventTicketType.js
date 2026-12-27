module.exports = (sequelize, DataTypes) => {
  return sequelize.define('EventTicketType', {
    ticket_type_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    event_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    type_name: { type: DataTypes.STRING(100), allowNull: false },
    price: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    total_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    available_quantity: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  }, { tableName: 'event_ticket_types' });
};
