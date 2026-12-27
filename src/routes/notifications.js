const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { Notification } = require('../models');

// GET /notifications — list latest 50 for the authenticated user
router.get('/', authenticate, async (req, res, next) => {
  try {
    const notifications = await Notification.findAll({
      where: { user_id: req.user.user_id },
      order: [['created_at', 'DESC']],
      limit: 50,
    });
    res.json({ success: true, data: notifications });
  } catch (err) {
    next(err);
  }
});

// PUT /notifications/read-all — mark all as read
router.put('/read-all', authenticate, async (req, res, next) => {
  try {
    await Notification.update(
      { is_read: true },
      { where: { user_id: req.user.user_id } }
    );
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
});

// PUT /notifications/:id/read — mark single notification as read
router.put('/:id/read', authenticate, async (req, res, next) => {
  try {
    const [updated] = await Notification.update(
      { is_read: true },
      { where: { notification_id: req.params.id, user_id: req.user.user_id } }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
