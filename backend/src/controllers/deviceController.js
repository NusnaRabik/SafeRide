const { z } = require('zod');
const { Op } = require('sequelize');
const { Device, Ride, Incident } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

// A helmet counts as online if the backend heard from it this recently
const ONLINE_MS = 10 * 60 * 1000;

// A ride still "active" after this long was abandoned (see rideController); it must not block anything
const ABANDONED_AFTER_MS = 12 * 60 * 60 * 1000;

// What the app receives. The pairing code is a secret and is never sent.
const toJson = (d) => ({
  id: d.id,
  deviceUid: d.deviceUid,
  name: d.name,
  firmwareVersion: d.firmwareVersion,
  batteryPercent: d.batteryPercent,
  lastSeenAt: d.lastSeenAt,
  pairedAt: d.pairedAt,
  online: !!(d.lastSeenAt && Date.now() - new Date(d.lastSeenAt).getTime() < ONLINE_MS),
});

const pairSchema = z.object({
  deviceUid: z.string().trim().min(1, 'Enter the helmet ID').max(50, 'That helmet ID is too long'),
  pairingCode: z.string().trim().max(20).optional().nullable(),
});

// GET /api/devices
// View the logged-in user's paired helmets.
exports.getDevices = asyncHandler(async (req, res) => {
  const devices = await Device.findAll({
    where: { userId: req.user.id },
    order: [['pairedAt', 'DESC']],
  });

  res.json({ count: devices.length, devices: devices.map(toJson) });
});

// POST /api/devices/pair
// Pair an existing registered helmet using its UID (and its pairing code, if it has one).
exports.pairDevice = asyncHandler(async (req, res) => {
  const { deviceUid, pairingCode } = pairSchema.parse(req.body || {});

  const device = await Device.findOne({ where: { deviceUid } });

  if (!device) {
    throw new ApiError(404, 'Helmet not found. Check the helmet ID.');
  }

  if (device.userId && device.userId !== req.user.id) {
    throw new ApiError(409, 'This helmet is already paired with another user');
  }

  // Pairing again is harmless: just report success
  if (device.userId === req.user.id) {
    return res.json({ message: 'This helmet is already paired with your account', alreadyPaired: true, device: toJson(device) });
  }

  if (device.pairingCode && (pairingCode || '').toUpperCase() !== device.pairingCode.toUpperCase()) {
    throw new ApiError(403, pairingCode ? 'Wrong pairing code' : 'Enter the pairing code printed on your helmet');
  }

  await device.update({
    userId: req.user.id,
    pairedAt: new Date(),
  });

  res.status(200).json({
    message: 'Helmet paired successfully',
    alreadyPaired: false,
    device: toJson(device),
  });
});

// DELETE /api/devices/:id
// Unpair a helmet owned by the logged-in user.
exports.unpairDevice = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new ApiError(400, 'Invalid device ID');
  }

  const device = await Device.findOne({
    where: { id, userId: req.user.id },
  });

  if (!device) {
    throw new ApiError(404, 'Paired helmet not found');
  }

  // Unpairing switches accident alerts off, so never while the rider is relying on them
  const activeRide = await Ride.findOne({
    where: {
      userId: req.user.id,
      status: 'ACTIVE',
      startedAt: { [Op.gt]: new Date(Date.now() - ABANDONED_AFTER_MS) },
    },
  });
  if (activeRide) {
    throw new ApiError(409, "You can't unpair your helmet during a ride. End your ride first.");
  }
  const waiting = await Incident.findOne({ where: { userId: req.user.id, status: 'AWAITING_RIDER' } });
  if (waiting) {
    throw new ApiError(409, 'An accident alert is waiting for your answer. Respond to it first.');
  }

  await device.update({
    userId: null,
    pairedAt: null,
  });

  res.json({ message: 'Helmet unpaired successfully' });
});
