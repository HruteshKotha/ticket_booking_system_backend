const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const BookingController = require('../controllers/BookingController');

router.get('/my',       authenticate, BookingController.myBookings);
router.get('/:id',      authenticate, BookingController.getBooking);
router.post('/event',   authenticate,
  body('event_id').isInt({ min: 1 }),
  body('tickets').isArray({ min: 1 }),
  body('tickets.*.ticket_type_id').isInt({ min: 1 }),
  body('tickets.*.quantity').isInt({ min: 1 }),
  body('offer_code').optional().isString(),
  validate,
  BookingController.createEventBooking
);
router.post('/',        authenticate,
  body('show_id').isInt({ min: 1 }),
  body('seat_ids').isArray({ min: 1 }),
  body('offer_code').optional().isString(),
  validate,
  BookingController.createBooking
);
router.post('/:id/cancel', authenticate, BookingController.cancelBooking);

module.exports = router;
