
const { z } = require('zod');
const { Notification } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// Get notifications for the logged-in rider.
exports.getNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.findAll({
    where: { recipientUserId: req.user.id },
    attributes: [
      'id',
      'incidentId',
      'channel',
      'status',
      'sentAt',
      'readAt',
    ],
    order: [['id', 'DESC']],
    limit: 50,
  });

  res.json({
    count: notifications.length,
    notifications,
  });
});

// Mark a notification as read.
exports.markAsRead = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new ApiError(400, 'Invalid notification ID');
  }

  const notification = await Notification.findOne({
    where: {
      id,
      recipientUserId: req.user.id,
    },
  });

  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  if (!notification.readAt) {
    await notification.update({ readAt: new Date() });
  }

  res.json({
    message: 'Notification marked as read',
    notification: {
      id: notification.id,
      readAt: notification.readAt,
    },
  });
});
