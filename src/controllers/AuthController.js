const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sequelize, User, UserProfile, UserPreference, Reward } = require('../models');

const SALT_ROUNDS = 10;

function signUserToken(user) {
  return jwt.sign(
    { user_id: user.user_id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function normalizeMobile(raw) {
  const cleaned = String(raw || '').replace(/[\s()-]/g, '').trim();
  return cleaned || null;
}

async function createUserAccount({ full_name, email, mobile_number, password }) {
  const transaction = await sequelize.transaction();
  try {
    const existingEmail = await User.findOne({ where: { email }, transaction });
    if (existingEmail) {
      await transaction.rollback();
      const err = new Error('An account with this email already exists');
      err.statusCode = 409;
      throw err;
    }

    if (mobile_number) {
      const existingMobile = await User.findOne({ where: { phone_number: mobile_number }, transaction });
      if (existingMobile) {
        await transaction.rollback();
        const err = new Error('An account with this mobile number already exists');
        err.statusCode = 409;
        throw err;
      }
    }

    const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

    const user = await User.create(
      {
        full_name,
        email,
        phone_number: mobile_number || null,
        password_hash,
        role: 'USER',
        account_status: 'ACTIVE',
      },
      { transaction }
    );

    await UserProfile.create(
      { user_id: user.user_id, full_name },
      { transaction }
    );
    await UserPreference.create({ user_id: user.user_id }, { transaction });
    await Reward.create({ user_id: user.user_id, balance_points: 0 }, { transaction });

    await transaction.commit();
    return user;
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }
    throw error;
  }
}

class AuthController {
  // POST /api/auth/signup
  static async signup(req, res, next) {
    try {
      const full_name = (req.body.full_name || '').trim();
      const email = (req.body.email || '').trim().toLowerCase();
      const mobile_number = normalizeMobile(req.body.mobile_number || req.body.phone_number);
      const password = req.body.password || '';

      const user = await createUserAccount({ full_name, email, mobile_number, password });
      const token = signUserToken(user);

      return res.status(201).json({
        success: true,
        message: 'Account created successfully',
        data: {
          token,
          user: {
            user_id: user.user_id,
            full_name,
            email: user.email,
            mobile_number: user.phone_number,
            role: user.role,
            created_at: user.createdAt,
            is_new_user: true,
          },
        },
      });
    } catch (error) {
      if (error.statusCode === 409) {
        return res.status(409).json({ success: false, message: error.message });
      }
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
          success: false,
          message: 'An account with this email or mobile number already exists',
        });
      }
      next(error);
    }
  }

  // POST /api/auth/register
  static async register(req, res, next) {
    try {
      const full_name = (req.body.full_name || '').trim();
      const email = (req.body.email || '').trim().toLowerCase();
      const mobile_number = normalizeMobile(req.body.mobile_number || req.body.phone_number);
      const password = req.body.password || '';

      const user = await createUserAccount({ full_name, email, mobile_number, password });
      const token = signUserToken(user);

      return res.status(201).json({
        success: true,
        message: 'Account created successfully',
        data: {
          token,
          user: {
            user_id: user.user_id,
            full_name,
            email: user.email,
            mobile_number: user.phone_number,
            role: user.role,
            is_new_user: true,
          },
        },
      });
    } catch (error) {
      if (error.statusCode === 409) {
        return res.status(409).json({ success: false, message: error.message });
      }
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({
          success: false,
          message: 'An account with this email or mobile number already exists',
        });
      }
      next(error);
    }
  }

  // POST /api/auth/login
  static async login(req, res, next) {
    try {
      const email = (req.body.email || '').trim().toLowerCase();
      const password = req.body.password || '';

      const user = await User.findOne({ where: { email } });
      if (!user || !user.password_hash) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password',
        });
      }

      if (user.account_status !== 'ACTIVE') {
        return res.status(403).json({
          success: false,
          message: 'This account is not active',
        });
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password',
        });
      }

      const profile = await UserProfile.findOne({ where: { user_id: user.user_id } });
      const token = signUserToken(user);

      return res.json({
        success: true,
        message: 'Login successful',
        data: {
          token,
          user: {
            user_id: user.user_id,
            full_name: profile?.full_name || null,
            email: user.email,
            role: user.role,
            is_new_user: false,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // GET /api/auth/me
  static async getMe(req, res, next) {
    try {
      const profile = await UserProfile.findOne({ where: { user_id: req.user.user_id } });
      return res.json({
        success: true,
        data: {
          user_id: req.user.user_id,
          full_name: profile?.full_name || null,
          phone_number: req.user.phone_number,
          email: req.user.email,
          role: req.user.role,
          account_status: req.user.account_status,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // POST /api/auth/logout & DELETE /api/auth/session
  static async signOut(req, res) {
    return res.json({ success: true, message: 'Signed out successfully' });
  }
}

module.exports = AuthController;
