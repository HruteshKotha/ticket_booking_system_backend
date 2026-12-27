module.exports = (sequelize, DataTypes) => sequelize.define('GiftCard', {
  card_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  card_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  initial_value: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  balance: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  issued_to: { type: DataTypes.BIGINT.UNSIGNED },
  is_active: { type: DataTypes.BOOLEAN, defaultValue: true, allowNull: false },
  expires_at: { type: DataTypes.DATEONLY },
}, { tableName: 'gift_cards' });
