const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const MovieController = require('../controllers/MovieController');

router.get('/',          MovieController.listMovies);
router.get('/upcoming',  MovieController.getUpcoming);
router.get('/now-showing', MovieController.getNowShowing);
router.get('/:id',       MovieController.getMovie);
router.get('/:id/shows', MovieController.getMovieShows);

module.exports = router;
