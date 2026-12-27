module.exports = (sequelize, DataTypes) => {
  return sequelize.define('User', {
    user_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    firebase_uid: { type: DataTypes.STRING(128), allowNull: true, unique: true },
    full_name: { type: DataTypes.STRING(150), allowNull: true },
    phone_number: { type: DataTypes.STRING(20), unique: true },
    email: { type: DataTypes.STRING(255), unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: true },
    role: {
      type: DataTypes.ENUM('USER', 'ADMIN'),
      defaultValue: 'USER',
      allowNull: false,
    },
    account_status: {
      type: DataTypes.ENUM('ACTIVE', 'SUSPENDED', 'DELETION_PENDING'),
      defaultValue: 'ACTIVE',
      allowNull: false,
    },
  }, { tableName: 'users' });
};
