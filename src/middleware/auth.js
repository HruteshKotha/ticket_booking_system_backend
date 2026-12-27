const jwt = require('jsonwebtoken');
const { User } = require('../models');

/**
 * Middleware: Authenticate requests using CineBook JWT.
 * Rejects missing, malformed, expired, or dev_/stub_ tokens.
 */
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.split('Bearer ')[1].trim();
    if (!token || token.startsWith('stub_') || token.startsWith('dev_')) {
      return res.status(401).json({ success: false, message: 'Invalid token' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.user_id) {
      return res.status(401).json({ success: false, message: 'Invalid token payload' });
    }

    const user = await User.findOne({
      where: { user_id: decoded.user_id, account_status: 'ACTIVE' },
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found or inactive' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token expired. Please sign in again.' });
    }
    return res.status(401).json({ success: false, message: 'Invalid token' });
  }
};

/**
 * Middleware: Require ADMIN role.
 * Must be used after authenticate middleware.
 */
const requireAdmin = (req, res, next) => {
  if (!req.user || req.user.account_status !== 'ACTIVE') {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }
  if (req.user.role !== 'ADMIN') {
    return res.status(403).json({ success: false, message: 'Admin access required' });
  }
  next();
};

/**
 * Middleware: Ensure the authenticated user can only access their own resources.
 * Uses the user_id from the database (set by authenticate), never from the client.
 */
const requireSelf = (paramName = 'userId') => {
  return (req, res, next) => {
    const resourceUserId = Number(req.params[paramName]);
    if (resourceUserId && resourceUserId !== req.user.user_id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    next();
  };
};

module.exports = { authenticate, requireAdmin, requireSelf };
