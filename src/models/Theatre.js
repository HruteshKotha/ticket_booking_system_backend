module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Theatre', {
    theatre_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    theatre_name: { type: DataTypes.STRING(200), allowNull: false },
    address: { type: DataTypes.TEXT, allowNull: false },
    city: { type: DataTypes.STRING(100), allowNull: false },
    state: { type: DataTypes.STRING(100) },
    pincode: { type: DataTypes.STRING(10) },
    latitude: { type: DataTypes.DECIMAL(10, 7) },
    longitude: { type: DataTypes.DECIMAL(10, 7) },
    facilities: { type: DataTypes.JSON }, // parking, food, wheelchair etc
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
  }, { tableName: 'theatres' });
};
