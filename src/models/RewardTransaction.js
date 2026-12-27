module.exports = (sequelize, DataTypes) => sequelize.define('RewardTransaction', {
  txn_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  booking_id: { type: DataTypes.BIGINT.UNSIGNED },
  points: { type: DataTypes.INTEGER, allowNull: false },
  type: { type: DataTypes.ENUM('EARNED', 'REDEEMED', 'EXPIRED', 'ADJUSTED'), allowNull: false },
  description: { type: DataTypes.STRING(300) },
}, { tableName: 'reward_transactions' });
