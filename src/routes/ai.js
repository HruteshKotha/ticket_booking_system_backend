const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const { aiLimiter, validateAiInput } = require('../middleware/aiSecurity');
const AIController = require('../controllers/AIController');

// User AI endpoints (JWT required)
router.get('/status', authenticate, aiLimiter, AIController.getStatus);
router.post('/recommendations', authenticate, aiLimiter, validateAiInput, AIController.recommendations);
router.post('/support', authenticate, aiLimiter, validateAiInput, AIController.support);
router.post('/assistant', authenticate, aiLimiter, validateAiInput, AIController.assistant);

// Admin AI endpoints (Admin JWT required)
router.get('/admin/status', adminAuth, aiLimiter, AIController.getStatus);
router.post('/admin/insights', adminAuth, aiLimiter, validateAiInput, AIController.adminInsights);

module.exports = router;
