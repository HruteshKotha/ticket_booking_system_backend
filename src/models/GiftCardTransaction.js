module.exports = (sequelize, DataTypes) => sequelize.define('GiftCardTransaction', {
  gc_txn_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  card_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  booking_id: { type: DataTypes.BIGINT.UNSIGNED },
  user_id: { type: DataTypes.BIGINT.UNSIGNED },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  type: { type: DataTypes.ENUM('CREDIT', 'DEBIT'), allowNull: false },
  note: { type: DataTypes.STRING(300) },
}, { tableName: 'gift_card_transactions' });
