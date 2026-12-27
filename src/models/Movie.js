module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Movie', {
    movie_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    movie_name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT },
    language: { type: DataTypes.STRING(80) },
    genre: { type: DataTypes.STRING(120) },
    duration_minutes: { type: DataTypes.SMALLINT.UNSIGNED },
    rating: { type: DataTypes.DECIMAL(3, 1) },
    poster_url: { type: DataTypes.STRING(1000) },
    banner_url: { type: DataTypes.STRING(1000) },
    trailer_url: { type: DataTypes.STRING(1000) },
    release_date: { type: DataTypes.DATEONLY },
    movie_status: {
      type: DataTypes.ENUM('UPCOMING', 'NOW_SHOWING', 'INACTIVE'),
      defaultValue: 'UPCOMING', allowNull: false,
    },
    director: { type: DataTypes.STRING(200) },
    certificate: { type: DataTypes.STRING(10) }, // U, A, UA
  }, { tableName: 'movies' });
};
