module.exports = (sequelize, DataTypes) => sequelize.define('Reward', {
  reward_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT, allowNull: false, unique: true },
  balance_points: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { tableName: 'rewards' });
