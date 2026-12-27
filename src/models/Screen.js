module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Screen', {
    screen_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    theatre_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    screen_name: { type: DataTypes.STRING(100), allowNull: false },
    total_seats: { type: DataTypes.SMALLINT.UNSIGNED },
    screen_type: { type: DataTypes.STRING(50) }, // 2D, 3D, IMAX, 4DX
  }, { tableName: 'screens' });
};
