module.exports = (sequelize, DataTypes) => {
  return sequelize.define('MovieCast', {
    cast_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    movie_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    actor_name: { type: DataTypes.STRING(200), allowNull: false },
    role_name: { type: DataTypes.STRING(200) },
    photo_url: { type: DataTypes.STRING(1000) },
    sort_order: { type: DataTypes.TINYINT.UNSIGNED, defaultValue: 0 },
  }, { tableName: 'movie_cast' });
};
