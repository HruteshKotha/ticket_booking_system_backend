module.exports = (sequelize, DataTypes) => sequelize.define('Notification', {
  notification_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT },
  type: { type: DataTypes.ENUM('BOOKING', 'PAYMENT', 'OFFER', 'REMINDER', 'GENERAL') },
  reference_id: { type: DataTypes.STRING(100) },
  is_read: { type: DataTypes.BOOLEAN, defaultValue: false },
}, { tableName: 'notifications' });
