module.exports = (sequelize, DataTypes) => sequelize.define('Reward', {
  reward_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
  balance_points: { type: DataTypes.INTEGER.UNSIGNED, defaultValue: 0 },
}, { tableName: 'rewards' });
