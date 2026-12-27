const request = require('supertest');
const bcrypt = require('bcryptjs');
const { Sequelize, DataTypes } = require('sequelize');

let app;
let sequelize;
let User;
let UserProfile;
let UserPreference;
let Reward;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DISABLE_RATE_LIMIT = 'true';
  process.env.JWT_SECRET = 'test_signup_jwt_secret_12345';

  sequelize = new Sequelize('sqlite::memory:', {
    logging: false,
    define: { underscored: true, timestamps: true },
  });

  User = sequelize.define('User', {
    user_id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    firebase_uid: { type: DataTypes.STRING(128), allowNull: true, unique: true },
    full_name: { type: DataTypes.STRING(150), allowNull: true },
    phone_number: { type: DataTypes.STRING(20), unique: true },
    email: { type: DataTypes.STRING(255), unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: true },
    role: { type: DataTypes.STRING(10), defaultValue: 'USER', allowNull: false },
    account_status: { type: DataTypes.STRING(20), defaultValue: 'ACTIVE', allowNull: false },
  }, { tableName: 'users' });

  UserProfile = sequelize.define('UserProfile', {
    profile_id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false },
    full_name: { type: DataTypes.STRING(150) },
  }, { tableName: 'user_profiles' });

  UserPreference = sequelize.define('UserPreference', {
    pref_id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
  }, { tableName: 'user_preferences' });

  Reward = sequelize.define('Reward', {
    reward_id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
    balance_points: { type: DataTypes.INTEGER, defaultValue: 0 },
  }, { tableName: 'rewards' });

  await sequelize.sync({ force: true });

  jest.resetModules();
  jest.doMock('../src/models', () => ({
    sequelize,
    Sequelize,
    User,
    UserProfile,
    UserPreference,
    Reward,
  }));

  app = require('../src/app');
});

afterAll(async () => {
  if (sequelize) await sequelize.close();
});

describe('POST /api/auth/signup — User Registration', () => {
  const validUser = {
    full_name: 'Aarav Sharma',
    email: 'Aarav.Sharma@Gmail.com',
    mobile_number: '+91 98765 43210',
    password: 'StrongPass@123',
  };

  test('1. Successful signup hashes password, saves user/profile/prefs/rewards, omits password_hash', async () => {
    const res = await request(app).post('/api/auth/signup').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.email).toBe('aarav.sharma@gmail.com');
    expect(res.body.data.user.mobile_number).toBe('+919876543210');
    expect(res.body.data.user.full_name).toBe('Aarav Sharma');
    expect(res.body.data.user.password_hash).toBeUndefined();

    const dbUser = await User.findOne({ where: { email: 'aarav.sharma@gmail.com' } });
    expect(dbUser).not.toBeNull();
    expect(dbUser.full_name).toBe('Aarav Sharma');
    expect(dbUser.phone_number).toBe('+919876543210');
    expect(dbUser.password_hash).not.toBe(validUser.password);
    expect(await bcrypt.compare(validUser.password, dbUser.password_hash)).toBe(true);

    const profile = await UserProfile.findOne({ where: { user_id: dbUser.user_id } });
    const pref = await UserPreference.findOne({ where: { user_id: dbUser.user_id } });
    const reward = await Reward.findOne({ where: { user_id: dbUser.user_id } });
    expect(profile?.full_name).toBe('Aarav Sharma');
    expect(pref).not.toBeNull();
    expect(reward?.balance_points).toBe(0);
  });

  test('2. Duplicate email registration returns 409', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      ...validUser,
      email: '  AARAV.SHARMA@gmail.com  ',
      mobile_number: '+919999988888',
    });
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('3. Duplicate mobile number registration returns 409', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      ...validUser,
      email: 'other.user@gmail.com',
      mobile_number: '+919876543210',
    });
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('4. Invalid email returns 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      ...validUser,
      email: 'not-an-email',
      mobile_number: '+919111122222',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('5. Invalid mobile number returns 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      ...validUser,
      email: 'valid2@gmail.com',
      mobile_number: '12345',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('6. Weak password returns 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      ...validUser,
      email: 'valid3@gmail.com',
      mobile_number: '+919222233333',
      password: 'password',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('7. Missing required fields returns 400', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'missing@gmail.com',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('8. Existing login works for newly signed-up user and rejects wrong password', async () => {
    const okLogin = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma@gmail.com',
      password: validUser.password,
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.token).toBeTruthy();

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma@gmail.com',
      password: 'WrongPassword@1',
    });
    expect(badLogin.status).toBe(401);
  });
});
