module.exports = (sequelize, DataTypes) => sequelize.define('RewardTransaction', {
  txn_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  user_id: { type: DataTypes.BIGINT, allowNull: false },
  booking_id: { type: DataTypes.BIGINT },
  points: { type: DataTypes.INTEGER, allowNull: false },
  type: { type: DataTypes.ENUM('EARNED', 'REDEEMED', 'EXPIRED', 'ADJUSTED'), allowNull: false },
  description: { type: DataTypes.STRING(300) },
}, { tableName: 'reward_transactions' });
