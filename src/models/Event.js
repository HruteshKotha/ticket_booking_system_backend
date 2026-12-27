module.exports = (sequelize, DataTypes) => {
  return sequelize.define('Event', {
    event_id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    event_name: { type: DataTypes.STRING(200), allowNull: false },
    category: { type: DataTypes.ENUM('CONCERT', 'SPORTS', 'COMEDY', 'THEATRE', 'FESTIVAL', 'WORKSHOP', 'OTHER') },
    description: { type: DataTypes.TEXT },
    banner_url: { type: DataTypes.STRING(1000) },
    venue_id: { type: DataTypes.BIGINT.UNSIGNED },
    venue_name: { type: DataTypes.STRING(200) },
    venue_address: { type: DataTypes.TEXT },
    event_date: { type: DataTypes.DATE, allowNull: false },
    entry_instructions: { type: DataTypes.TEXT },
    age_restriction: { type: DataTypes.STRING(100) },
    event_status: {
      type: DataTypes.ENUM('UPCOMING', 'ACTIVE', 'CANCELLED', 'COMPLETED'),
      defaultValue: 'UPCOMING',
    },
  }, { tableName: 'events' });
};
