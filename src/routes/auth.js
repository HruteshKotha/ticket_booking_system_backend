const express = require('express');
const router = express.Router();
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { signupValidator, registerValidator, loginValidator } = require('../validators/authValidator');
const AuthController = require('../controllers/AuthController');

// POST /api/auth/signup — user registration with full_name, email, mobile_number & password
router.post('/signup', signupValidator, validate, AuthController.signup);

// POST /api/auth/register — create account with email & password (legacy/mobile)
router.post('/register', registerValidator, validate, AuthController.register);

// POST /api/auth/login — authenticate with email & password
router.post('/login', loginValidator, validate, AuthController.login);

// GET /api/auth/me — get current user session info
router.get('/me', authenticate, AuthController.getMe);

// POST /api/auth/logout & DELETE /api/auth/session — sign out
router.post('/logout', authenticate, AuthController.signOut);
router.delete('/session', authenticate, AuthController.signOut);

module.exports = router;
