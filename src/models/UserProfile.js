module.exports = (sequelize, DataTypes) => {
  return sequelize.define('UserProfile', {
    profile_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    full_name: { type: DataTypes.STRING(150) },
    profile_image_url: { type: DataTypes.STRING(1000) },
    date_of_birth: { type: DataTypes.DATEONLY },
    gender: { type: DataTypes.ENUM('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY') },
  }, { tableName: 'user_profiles' });
};
