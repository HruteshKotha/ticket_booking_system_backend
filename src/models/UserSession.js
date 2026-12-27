module.exports = (sequelize, DataTypes) => {
  return sequelize.define('UserSession', {
    session_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT, allowNull: false },
    device_info: { type: DataTypes.STRING(500) },
    ip_address: { type: DataTypes.STRING(50) },
    is_revoked: { type: DataTypes.BOOLEAN, defaultValue: false },
    expires_at: { type: DataTypes.DATE },
  }, { tableName: 'user_sessions' });
};
