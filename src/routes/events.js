const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const EventController = require('../controllers/EventController');

router.get('/',    EventController.listEvents);
router.get('/:id', EventController.getEvent);

module.exports = router;
