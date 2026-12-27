module.exports = (sequelize, DataTypes) => sequelize.define('Location', {
  location_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  city: { type: DataTypes.STRING(100), allowNull: false },
  state: { type: DataTypes.STRING(100) },
  latitude: { type: DataTypes.DECIMAL(10, 7) },
  longitude: { type: DataTypes.DECIMAL(10, 7) },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
}, { tableName: 'locations' });
