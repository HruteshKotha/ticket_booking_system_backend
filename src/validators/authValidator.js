const { body } = require('express-validator');

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,72}$/;
const MOBILE_REGEX = /^\+?[1-9]\d{9,14}$/;

/** POST /api/auth/signup — strict web signup validation */
const signupValidator = [
  body('full_name')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 150 })
    .withMessage('Full name must be between 2 and 150 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),

  body('mobile_number')
    .trim()
    .notEmpty()
    .withMessage('Mobile number is required')
    .customSanitizer((val) => String(val || '').replace(/[\s()-]/g, ''))
    .matches(MOBILE_REGEX)
    .withMessage('Enter a valid mobile number (10 to 15 digits, optional + country code)'),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .matches(STRONG_PASSWORD_REGEX)
    .withMessage('Password must be 8+ characters with uppercase, lowercase, number, and special character'),
];

/** POST /api/auth/register */
const registerValidator = [
  body('full_name')
    .trim()
    .notEmpty()
    .withMessage('Full name is required')
    .isLength({ min: 2, max: 150 })
    .withMessage('Full name must be between 2 and 150 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters'),
];

/** POST /api/auth/login */
const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),

  body('password')
    .notEmpty()
    .withMessage('Password is required'),
];

module.exports = { signupValidator, registerValidator, loginValidator };
