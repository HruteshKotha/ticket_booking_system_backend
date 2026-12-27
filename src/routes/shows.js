const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const ShowController = require('../controllers/ShowController');

router.get('/:id/seats', ShowController.getShowSeats);
router.get('/:id',       ShowController.getShow);

module.exports = router;
