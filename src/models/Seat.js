module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Seat', {
    seat_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    screen_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    row_label: { type: DataTypes.STRING(10), allowNull: false },
    seat_number: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
    seat_category: {
      type: DataTypes.ENUM('SILVER', 'GOLD', 'PLATINUM', 'RECLINER'),
      allowNull: false,
    },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
  }, {
    tableName: 'seats',
    indexes: [{ unique: true, fields: ['screen_id', 'row_label', 'seat_number'] }],
  });
};
