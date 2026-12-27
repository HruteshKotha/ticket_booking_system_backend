require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const { sequelize, User, UserProfile, UserPreference, Reward } = require('../src/models');

async function createProductionAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const fullName = (process.env.ADMIN_NAME || 'CineBook Admin').trim();

  if (!email || !email.includes('@')) {
    console.error('❌ Set ADMIN_EMAIL environment variable to a valid email address.');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('❌ Set ADMIN_PASSWORD environment variable (minimum 8 characters).');
    process.exit(1);
  }

  const transaction = await sequelize.transaction();
  try {
    const password_hash = await bcrypt.hash(password, 10);
    const [user, created] = await User.findOrCreate({
      where: { email },
      defaults: {
        email,
        password_hash,
        role: 'ADMIN',
        account_status: 'ACTIVE',
      },
      transaction,
    });

    if (!created) {
      await user.update(
        { password_hash, role: 'ADMIN', account_status: 'ACTIVE' },
        { transaction }
      );
    }

    await UserProfile.findOrCreate({
      where: { user_id: user.user_id },
      defaults: { user_id: user.user_id, full_name: fullName },
      transaction,
    });
    await UserPreference.findOrCreate({
      where: { user_id: user.user_id },
      defaults: { user_id: user.user_id },
      transaction,
    });
    await Reward.findOrCreate({
      where: { user_id: user.user_id },
      defaults: { user_id: user.user_id, balance_points: 0 },
      transaction,
    });

    await transaction.commit();
    console.log(`✅ Admin account ${created ? 'created' : 'updated'} for ${email} (user_id=${user.user_id})`);
  } catch (err) {
    await transaction.rollback();
    console.error('❌ Failed to create/update admin account:', err.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

createProductionAdmin();
