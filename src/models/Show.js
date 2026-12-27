module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Show', {
    show_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    movie_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    screen_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    starts_at: { type: DataTypes.DATE, allowNull: false },
    ends_at: { type: DataTypes.DATE },
    show_status: {
      type: DataTypes.ENUM('SCHEDULED', 'CANCELLED', 'COMPLETED'),
      defaultValue: 'SCHEDULED', allowNull: false,
    },
    language: { type: DataTypes.STRING(80) },
    format: { type: DataTypes.STRING(20) }, // 2D, 3D, IMAX
  }, { tableName: 'shows' });
};
