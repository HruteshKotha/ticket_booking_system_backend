const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const TheatreController = require('../controllers/TheatreController');

router.get('/nearby', TheatreController.getNearby);
router.get('/',       TheatreController.listTheatres);
router.get('/:id',    TheatreController.getTheatre);

module.exports = router;
