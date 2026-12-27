const { body, param } = require('express-validator');

/** POST /admin/movies — Create a new movie */
const createMovieValidator = [
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ max: 255 })
    .withMessage('Title must be at most 255 characters'),

  body('description')
    .optional()
    .isString(),

  body('duration_minutes')
    .isInt({ min: 1 })
    .withMessage('Duration must be a positive integer (minutes)'),

  body('language')
    .notEmpty()
    .withMessage('Language is required'),

  body('genre')
    .notEmpty()
    .withMessage('Genre is required'),

  body('release_date')
    .isISO8601()
    .withMessage('release_date must be a valid date (YYYY-MM-DD)'),

  body('rating')
    .optional()
    .isFloat({ min: 0, max: 10 })
    .withMessage('Rating must be between 0 and 10'),

  body('status')
    .optional()
    .isIn(['UPCOMING', 'NOW_SHOWING', 'ENDED'])
    .withMessage('status must be one of UPCOMING, NOW_SHOWING, ENDED'),

  body('poster_url')
    .optional()
    .isURL()
    .withMessage('poster_url must be a valid URL'),

  body('trailer_url')
    .optional()
    .isURL()
    .withMessage('trailer_url must be a valid URL'),

  body('certificate')
    .optional()
    .isIn(['U', 'UA', 'A', 'S'])
    .withMessage('certificate must be U, UA, A, or S'),
];

/** PUT /admin/movies/:id — Update a movie */
const updateMovieValidator = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Valid movie id required'),

  ...createMovieValidator.map((v) => v.optional()),
];

module.exports = { createMovieValidator, updateMovieValidator };
