const { z } = require('zod');
const { Op } = require('sequelize');
const { sequelize, User, UserSetting, Device, EmergencyContact } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { normalizePhone, isValidPhone } = require('../utils/phone');

// A helmet counts as "connected" if the backend heard from it this recently
const HELMET_ONLINE_MS = 10 * 60 * 1000;

async function profileJson(user) {
  const device = await Device.findOne({ where: { userId: user.id }, order: [['lastSeenAt', 'DESC']] });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    accountType: 'Rider Account',
    // No email/phone verification exists yet, so we do not claim the account is verified
    verified: false,
    connected: !!(device && device.lastSeenAt && Date.now() - new Date(device.lastSeenAt).getTime() < HELMET_ONLINE_MS),
  };
}

// ---------------------------------------------------------------- profile

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100, 'Name is too long'),
  // undefined = leave as is, ''/null = remove
  email: z.string().trim().max(150, 'Email is too long').optional().nullable(),
  phone: z.string().trim().max(20, 'Enter a valid mobile number').optional().nullable(),
});

// GET /api/profile
exports.getProfile = asyncHandler(async (req, res) => {
  res.json({ user: await profileJson(req.user) });
});

// PUT /api/profile
exports.updateProfile = asyncHandler(async (req, res) => {
  const body = profileSchema.parse(req.body);
  const user = req.user;
  const oldPhone = user.phone ?? null; // captured now: Sequelize forgets it after saving

  let email = user.email;
  if (body.email !== undefined) {
    email = body.email ? body.email.toLowerCase() : null;
    if (email && !z.string().email().safeParse(email).success) throw new ApiError(400, 'Enter a valid email address');
  }

  let phone = user.phone;
  if (body.phone !== undefined) {
    phone = body.phone ? normalizePhone(body.phone) : null;
    if (phone && !isValidPhone(phone)) throw new ApiError(400, 'Enter a valid mobile number');
  }

  // Email or phone is how the rider signs in, so one of them must remain
  if (!email && !phone) throw new ApiError(400, 'Keep at least an email address or a mobile number');

  if (email && email !== user.email && (await User.findOne({ where: { email, id: { [Op.ne]: user.id } } }))) {
    throw new ApiError(409, 'Email is already registered');
  }
  if (phone && phone !== user.phone && (await User.findOne({ where: { phone, id: { [Op.ne]: user.id } } }))) {
    throw new ApiError(409, 'Phone number is already registered');
  }

  await sequelize.transaction(async (t) => {
    await user.update({ name: body.name, email, phone }, { transaction: t });

    // Emergency contacts are matched to this account by phone number: keep that in step
    if (phone !== oldPhone) {
      await EmergencyContact.update({ linkedUserId: null }, { where: { linkedUserId: user.id }, transaction: t });
      if (phone) {
        await EmergencyContact.update(
          { linkedUserId: user.id },
          { where: { phone, userId: { [Op.ne]: user.id } }, transaction: t }
        );
      }
    }
  });

  res.json({ ok: true, user: await profileJson(user) });
});

// --------------------------------------------------------------- settings

const settingsSchema = z
  .object({
    emergencyAlerts: z.boolean().optional(),
    rideNotifications: z.boolean().optional(),
  })
  .strict();

const settingsJson = (s) => ({ emergencyAlerts: s.emergencyAlerts, rideNotifications: s.rideNotifications });

// GET /api/settings
exports.getSettings = asyncHandler(async (req, res) => {
  const [settings] = await UserSetting.findOrCreate({ where: { userId: req.user.id } });
  res.json({ settings: settingsJson(settings) });
});

// PUT /api/settings   body: any of { emergencyAlerts, rideNotifications }
exports.updateSettings = asyncHandler(async (req, res) => {
  const body = settingsSchema.parse(req.body);
  if (Object.keys(body).length === 0) throw new ApiError(400, 'Provide at least one setting to change');

  const [settings] = await UserSetting.findOrCreate({ where: { userId: req.user.id } });
  await settings.update(body);
  res.json({ settings: settingsJson(settings) });
});
