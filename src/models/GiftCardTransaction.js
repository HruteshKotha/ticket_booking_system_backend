module.exports = (sequelize, DataTypes) => sequelize.define('GiftCardTransaction', {
  gc_txn_id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
  card_id: { type: DataTypes.BIGINT, allowNull: false },
  booking_id: { type: DataTypes.BIGINT },
  user_id: { type: DataTypes.BIGINT },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  type: { type: DataTypes.ENUM('CREDIT', 'DEBIT'), allowNull: false },
  note: { type: DataTypes.STRING(300) },
}, { tableName: 'gift_card_transactions' });
