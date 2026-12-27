const { body } = require('express-validator');

const createBookingValidator = [
  body('show_id')
    .isInt({ min: 1 })
    .withMessage('Valid show_id required'),

  body('seat_ids')
    .isArray({ min: 1, max: 10 })
    .withMessage('1-10 seats required'),

  body('seat_ids.*')
    .isString()
    .notEmpty()
    .withMessage('Each seat_id must be a non-empty string'),

  body('offer_code')
    .optional()
    .isString()
    .trim()
    .withMessage('offer_code must be a string'),
];

module.exports = { createBookingValidator };
