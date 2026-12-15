const { z } = require('zod');
const { Ride, Device } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);
const label = z.string().trim().max(150, 'Place name is too long');

const startSchema = z.object({
  deviceId: z.number().int().positive().optional().nullable(),
  startLat: lat.optional(),
  startLng: lng.optional(),
  startLabel: label.optional(),
});

const endSchema = z.object({
  startLat: lat.optional(),
  startLng: lng.optional(),
  startLabel: label.optional(),
  distanceKm: z.number().min(0, 'Distance cannot be negative').max(2000, 'Distance is too large').optional(),
  endLat: lat.optional(),
  endLng: lng.optional(),
  endLabel: label.optional(),
});

// What the app receives. distance is a real number (MySQL returns DECIMAL as text).
const toJson = (r) => ({
  id: r.id,
  status: r.status,
  deviceId: r.deviceId,
  startedAt: r.startedAt,
  endedAt: r.endedAt,
  durationS: r.durationS,
  distanceKm: r.distanceKm === null || r.distanceKm === undefined ? null : Number(r.distanceKm),
  startLat: r.startLat,
  startLng: r.startLng,
  endLat: r.endLat,
  endLng: r.endLng,
  startLabel: r.startLabel,
  endLabel: r.endLabel,
  hasGps: r.startLat != null && r.endLat != null,
  // Seconds since the ride began, measured by the server's clock (the phone's clock may be off)
  elapsedS: r.status === 'ACTIVE' ? Math.max(0, Math.floor((Date.now() - new Date(r.startedAt).getTime()) / 1000)) : null,
});

// A ride still "active" after this long was abandoned (app killed, phone lost...)
const ABANDONED_AFTER_MS = 12 * 60 * 60 * 1000;

// GET /api/rides
// Get ride history for the logged-in rider.
exports.getRides = asyncHandler(async (req, res) => {
  const rides = await Ride.findAll({
    where: { userId: req.user.id },
    order: [['startedAt', 'DESC']],
    limit: 50,
  });

  res.json({ count: rides.length, rides: rides.map(toJson) });
});

// GET /api/rides/active
// Get the rider's current active ride.
exports.getActiveRide = asyncHandler(async (req, res) => {
  const ride = await Ride.findOne({
    where: {
      userId: req.user.id,
      status: 'ACTIVE',
    },
    order: [['startedAt', 'DESC']],
  });

  res.json({ ride: ride ? toJson(ride) : null });
});

// POST /api/rides/start
// Start a new ride. If one is already active (the app was closed mid-ride), that ride is
// returned instead of an error, so the app can carry on and show the true elapsed time.
exports.startRide = asyncHandler(async (req, res) => {
  const body = startSchema.parse(req.body || {});

  let activeRide = await Ride.findOne({
    where: {
      userId: req.user.id,
      status: 'ACTIVE',
    },
    order: [['startedAt', 'DESC']],
  });

  if (activeRide && Date.now() - new Date(activeRide.startedAt).getTime() > ABANDONED_AFTER_MS) {
    // Close it with no duration rather than showing a ride that "lasted" days
    await activeRide.update({ status: 'COMPLETED', endedAt: activeRide.startedAt, durationS: 0 });
    activeRide = null;
  }

  if (activeRide) {
    return res.json({ message: 'Ride already in progress', resumed: true, ride: toJson(activeRide) });
  }

  // Link the ride to a helmet: the one given, otherwise the rider's most recently paired one
  let device = null;
  if (body.deviceId) {
    device = await Device.findOne({ where: { id: body.deviceId, userId: req.user.id } });
    if (!device) throw new ApiError(404, 'Paired helmet not found');
  } else {
    device = await Device.findOne({ where: { userId: req.user.id }, order: [['pairedAt', 'DESC']] });
  }

  const ride = await Ride.create({
    userId: req.user.id,
    deviceId: device ? device.id : null,
    status: 'ACTIVE',
    startedAt: new Date(),
    startLat: body.startLat ?? null,
    startLng: body.startLng ?? null,
    startLabel: body.startLabel || null,
  });

  res.status(201).json({
    message: 'Ride started successfully',
    resumed: false,
    ride: toJson(ride),
  });
});

// POST /api/rides/:id/end
// End an active ride. Optionally records the distance and where it ended.
exports.endRide = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id < 1) {
    throw new ApiError(400, 'Invalid ride ID');
  }

  const body = endSchema.parse(req.body || {});

  const ride = await Ride.findOne({
    where: {
      id,
      userId: req.user.id,
      status: 'ACTIVE',
    },
  });

  if (!ride) {
    throw new ApiError(404, 'Active ride not found');
  }

  const endedAt = new Date();
  const durationS = Math.max(
    0,
    Math.floor((endedAt.getTime() - new Date(ride.startedAt).getTime()) / 1000)
  );

  await ride.update({
    status: 'COMPLETED',
    endedAt,
    durationS,
    distanceKm: body.distanceKm ?? null,
    startLat: ride.startLat ?? body.startLat ?? null,
    startLng: ride.startLng ?? body.startLng ?? null,
    startLabel: ride.startLabel || body.startLabel || null,
    endLat: body.endLat ?? null,
    endLng: body.endLng ?? null,
    endLabel: body.endLabel || null,
  });

  res.json({
    message: 'Ride completed successfully',
    ride: toJson(ride),
  });
});
