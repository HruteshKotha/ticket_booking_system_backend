const express = require('express');
const router = express.Router();
const LocationController = require('../controllers/LocationController');
router.get('/', LocationController.listLocations);
module.exports = router;
