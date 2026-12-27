const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const WishlistController = require('../controllers/WishlistController');

router.get('/',        authenticate, WishlistController.getWishlist);
router.post('/',       authenticate, WishlistController.addItem);
router.delete('/:id',  authenticate, WishlistController.removeItem);

module.exports = router;
