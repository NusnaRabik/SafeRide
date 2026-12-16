const { z } = require('zod');
const { Op } = require('sequelize');
const { Incident, User, Notification } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const service = require('../services/incidentService');

const idFrom = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'Invalid incident ID');
  return id;
};

const sosSchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).optional(),
  rideId: z.number().int().positive().optional(),
});

// Accident history for the logged-in user: their own incidents (role RIDER) and the alerts
// they received as someone's emergency contact (role CONTACT), newest first.
exports.getMyIncidents = asyncHandler(async (req, res) => {
  const attributes = [
    'id', 'rideId', 'deviceId', 'trigger', 'status', 'detectedAt', 'respondedAt',
    'notifiedAt', 'lat', 'lng', 'accuracy', 'speedKmh', 'address',
  ];
  const rider = { model: User, as: 'rider', attributes: ['id', 'name'] };

  const [own, received] = await Promise.all([
    Incident.findAll({
      where: { userId: req.user.id },
      attributes,
      include: [rider],
      order: [['detectedAt', 'DESC'], ['id', 'DESC']],
      limit: 50,
    }),
    Incident.findAll({
      where: { userId: { [Op.ne]: req.user.id } },
      attributes,
      include: [
        rider,
        { model: Notification, as: 'notifications', where: { recipientUserId: req.user.id }, attributes: [], required: true },
      ],
      order: [['detectedAt', 'DESC'], ['id', 'DESC']],
      limit: 50,
    }),
  ]);

  const shape = (i, role) => ({ ...i.get({ plain: true }), rider: undefined, riderName: i.rider.name, role });
  const incidents = [...own.map((i) => shape(i, 'RIDER')), ...received.map((i) => shape(i, 'CONTACT'))]
    .sort((a, b) => new Date(b.detectedAt) - new Date(a.detectedAt) || b.id - a.id) // same second: newest id first
    .slice(0, 50);

  const responses = await Notification.findAll({
    where: { incidentId: incidents.map(i => i.id), acknowledgedAt: { [Op.ne]: null } },
    attributes: ['incidentId', 'recipientUserId', 'acknowledgedAt'],
  });
  const byIncident = new Map(responses.map(n => [n.incidentId, n]));
  for (const item of incidents) {
    const response = byIncident.get(item.id);
    item.acknowledgedAt = response?.acknowledgedAt || null;
    item.acknowledgedByMe = response?.recipientUserId === req.user.id;
  }
  res.json({ count: incidents.length, incidents });
});

exports.acknowledge = asyncHandler(async (req, res) => {
  res.json(await service.acknowledge(req.user.id, idFrom(req)));
});

// The rider's alert that is waiting for an answer right now, or null.
// The app asks this every few seconds, so it opens "Are you OK?" when the helmet reports an accident.
exports.getPending = asyncHandler(async (req, res) => {
  const incident = await Incident.findOne({
    where: { userId: req.user.id, status: 'AWAITING_RIDER' },
    order: [['detectedAt', 'DESC'], ['id', 'DESC']],
  });
  if (!incident) {
    const active = await Incident.findOne({
      where: {
        userId: req.user.id, trigger: 'AUTO', status: 'NOTIFIED',
        // Avoid opening historical unresolved alerts on login.
        notifiedAt: { [Op.gte]: new Date(Date.now() - 10 * 60 * 1000) },
      },
      attributes: ['id'], order: [['id', 'DESC']],
    });
    return res.json({ incident: null, activeAlertId: active?.id ?? null });
  }

  const json = service.toJson(incident);
  // Window already over: the server timer is alerting the contacts, so don't open a countdown
  if (json.secondsRemaining === 0) return res.json({ incident: null });
  res.json({ incident: json });
});

// Active alerts the user received as someone's emergency contact (the alert was sent and not yet
// marked safe). The app asks this every few seconds, so a contact's phone opens the alert screen
// without push notifications.
exports.getReceived = asyncHandler(async (req, res) => {
  const incidents = await Incident.findAll({
    where: { userId: { [Op.ne]: req.user.id }, status: 'NOTIFIED' },
    attributes: ['id', 'trigger', 'status', 'detectedAt', 'notifiedAt', 'lat', 'lng'],
    include: [
      { model: User, as: 'rider', attributes: ['id', 'name'] },
      { model: Notification, as: 'notifications', where: { recipientUserId: req.user.id }, attributes: ['id'], required: true },
    ],
    order: [['notifiedAt', 'DESC'], ['id', 'DESC']],
    limit: 5,
  });

  res.json({
    incidents: incidents.map((i) => ({
      id: i.id,
      notificationId: i.notifications[0].id,
      trigger: i.trigger,
      status: i.status,
      detectedAt: i.detectedAt,
      notifiedAt: i.notifiedAt,
      riderName: i.rider.name,
    })),
  });
});

// One incident: full detail for the rider, the alert view for a notified contact
exports.getIncident = asyncHandler(async (req, res) => {
  res.json(await service.getDetailFor(req.user.id, idFrom(req)));
});

// "I'M OK" - cancels the pending alert
exports.cancel = asyncHandler(async (req, res) => {
  const incident = await service.cancelByRider(req.user.id, idFrom(req));
  res.json({ incident: service.toJson(incident) });
});

// "SEND SOS NOW", or the app's own countdown reaching zero - alerts contacts now
exports.escalate = asyncHandler(async (req, res) => {
  const reason = req.body && req.body.reason === 'APP_TIMEOUT' ? 'APP_TIMEOUT' : 'RIDER_REQUESTED_HELP';
  const incident = await service.escalateByRider(req.user.id, idFrom(req), reason);
  res.json({ incident: service.toJson(incident) });
});

// Rider marks an alerted incident as over
exports.resolve = asyncHandler(async (req, res) => {
  const incident = await service.resolveByRider(req.user.id, idFrom(req));
  res.json({ incident: service.toJson(incident) });
});

// Attach a late phone fix without sending another SOS or overwriting helmet GPS.
exports.attachLocation = asyncHandler(async (req, res) => {
  const point = sosSchema.omit({ rideId: true }).required({ lat: true, lng: true }).parse(req.body);
  const [changed] = await Incident.update(point, {
    where: {
      id: idFrom(req), userId: req.user.id, status: 'NOTIFIED',
      detectedAt: { [Op.gte]: new Date(Date.now() - 600000) },
      lat: null, lng: null,
    },
  });
  if (!changed) throw new ApiError(409, 'No active alert awaiting a location');
  res.json({ updated: true });
});

// Manual SOS from the app (no helmet event needed)
exports.sos = asyncHandler(async (req, res) => {
  const body = sosSchema.parse(req.body || {});
  const { incident, created } = await service.startManualSos(req.user.id, body);
  res.status(created ? 201 : 200).json({ incident: service.toJson(incident) });
});
