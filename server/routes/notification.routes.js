const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const { getMyNotifications, markNotificationRead, markAllNotificationsRead } = require('../controllers/notification.controller');

const router = express.Router();
router.get('/', protect, getMyNotifications);
router.patch('/read-all', protect, markAllNotificationsRead);
router.patch('/:id/read', protect, markNotificationRead);
module.exports = router;
