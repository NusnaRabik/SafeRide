
const { z } = require('zod');
const { DeviceToken } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const tokenSchema = z.object({
  fcmToken: z.string().trim().min(20).max(255),
  platform: z.enum(['android', 'ios']).optional().default('android'),
});

// Register or update a push notification token.
exports.registerToken = asyncHandler(async (req, res) => {
  const body = tokenSchema.parse(req.body);

  const existingToken = await DeviceToken.findOne({
    where: { fcmToken: body.fcmToken },
  });

  let token;

  if (existingToken) {
    await existingToken.update({
      userId: req.user.id,
      platform: body.platform,
      lastUsedAt: new Date(),
    });
    token = existingToken;
  } else {
    token = await DeviceToken.create({
      ...body,
      userId: req.user.id,
      lastUsedAt: new Date(),
    });
  }

  res.json({
    message: 'Device token registered successfully',
    token: {
      id: token.id,
      platform: token.platform,
      lastUsedAt: token.lastUsedAt,
    },
  });
});

// Get registered tokens for the logged-in user.
exports.getTokens = asyncHandler(async (req, res) => {
  const tokens = await DeviceToken.findAll({
    where: { userId: req.user.id },
    attributes: ['id', 'platform', 'lastUsedAt'],
    order: [['lastUsedAt', 'DESC']],
  });

  res.json({ count: tokens.length, tokens });
});

// Remove a registered token.
exports.deleteToken = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new ApiError(400, 'Invalid token ID');
  }

  const token = await DeviceToken.findOne({
    where: { id, userId: req.user.id },
  });

  if (!token) {
    throw new ApiError(404, 'Device token not found');
  }

  await token.destroy();

  res.json({ message: 'Device token deleted successfully' });
});
