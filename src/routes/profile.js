const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const ProfileController = require('../controllers/ProfileController');

router.get('/',   authenticate, ProfileController.getProfile);
router.put('/',   authenticate, ProfileController.updateProfile);
router.delete('/', authenticate, ProfileController.deleteAccount);

module.exports = router;
