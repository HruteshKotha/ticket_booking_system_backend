const express = require('express');
const router = express.Router();
const AdminController = require('../controllers/AdminController');
const adminAuth = require('../middleware/adminAuth');

// Public route: Admin login
router.post('/login', AdminController.login);

// All subsequent routes require valid Admin JWT
router.use(adminAuth);

// Dashboard statistics
router.get('/stats', AdminController.getStats);

// Movie management
router.get('/movies', AdminController.listMovies);
router.post('/movies', AdminController.createMovie);
router.put('/movies/:id', AdminController.updateMovie);
router.delete('/movies/:id', AdminController.deleteMovie);

// Theatre & screen management
router.get('/theatres', AdminController.listTheatres);
router.post('/theatres', AdminController.createTheatre);
router.put('/theatres/:id', AdminController.updateTheatre);
router.delete('/theatres/:id', AdminController.deleteTheatre);
router.get('/screens', AdminController.listScreens);
router.post('/screens', AdminController.createScreen);
router.delete('/screens/:id', AdminController.deleteScreen);

// Show management
router.get('/shows', AdminController.listShows);
router.post('/shows', AdminController.createShow);
router.put('/shows/:id', AdminController.updateShow);
router.delete('/shows/:id', AdminController.deleteShow);

// Booking management
router.get('/bookings', AdminController.listBookings);
router.get('/bookings/:id', AdminController.getBooking);
router.post('/bookings/:id/cancel', AdminController.cancelBooking);

// User management
router.get('/users', AdminController.listUsers);
router.put('/users/:id/status', AdminController.updateUserStatus);
router.put('/users/:id/role', AdminController.updateUserRole);

// Live event management
router.get('/events', AdminController.listEvents);
router.post('/events', AdminController.createEvent);
router.put('/events/:id', AdminController.updateEvent);
router.delete('/events/:id', AdminController.deleteEvent);

// Offers & promo management
router.get('/offers', AdminController.listOffers);
router.post('/offers', AdminController.createOffer);
router.put('/offers/:id', AdminController.updateOffer);
router.delete('/offers/:id', AdminController.deleteOffer);

// Reports & analytics
router.get('/reports', AdminController.getReports);

module.exports = router;
