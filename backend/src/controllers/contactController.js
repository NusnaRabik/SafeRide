const { z } = require('zod');
const { Op } = require('sequelize');
const { EmergencyContact, User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { normalizePhone, isValidPhone } = require('../utils/phone');

// A rider can have at most this many emergency contacts
const MAX_CONTACTS = 5;

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter the contact's name").max(100, 'Name is too long'),
  phone: z.string().trim().min(1, 'Enter a phone number').max(20, 'Enter a valid mobile number'),
  relationship: z.string().trim().max(50, 'Relationship is too long').optional().nullable(),
  priority: z.number().int().min(1).max(10).optional(), // 1 = primary, 2+ = secondary
});

// What the app receives. Other people's account ids are never exposed, only whether
// the contact has a SafeRide account (needed to receive the alert).
const toJson = (c) => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  relationship: c.relationship,
  priority: c.priority,
  hasApp: c.linkedUserId != null,
});

const idFrom = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'Invalid contact ID');
  return id;
};

// Normalises and validates a number, rejects the rider's own number, finds the contact's account
async function resolvePhone(rawPhone, rider) {
  const phone = normalizePhone(rawPhone);
  if (!isValidPhone(phone) || (phone.startsWith('+94') && !/^\+94[1-9]\d{8}$/.test(phone))) {
    throw new ApiError(400, 'Enter a valid mobile number');
  }
  if (rider.phone && rider.phone === phone) throw new ApiError(400, "You can't add your own number as an emergency contact");
  const account = await User.findOne({ where: { phone, id: { [Op.ne]: rider.id } } });
  return { phone, linkedUserId: account ? account.id : null };
}

// GET /api/contacts
exports.getContacts = asyncHandler(async (req, res) => {
  const contacts = await EmergencyContact.findAll({
    where: { userId: req.user.id },
    order: [['priority', 'ASC'], ['id', 'ASC']],
  });

  res.json({ count: contacts.length, contacts: contacts.map(toJson) });
});

// POST /api/contacts
exports.createContact = asyncHandler(async (req, res) => {
  const body = contactSchema.parse(req.body);

  const existing = await EmergencyContact.findAll({ where: { userId: req.user.id }, attributes: ['phone'] });
  if (existing.length >= MAX_CONTACTS) {
    throw new ApiError(400, `You can add up to ${MAX_CONTACTS} emergency contacts`);
  }

  const { phone, linkedUserId } = await resolvePhone(body.phone, req.user);
  if (existing.some((c) => c.phone === phone)) throw new ApiError(409, 'This number is already one of your emergency contacts');

  const contact = await EmergencyContact.create({
    name: body.name,
    phone,
    relationship: body.relationship ?? null,
    priority: body.priority ?? 2,
    linkedUserId,
    userId: req.user.id,
  });

  res.status(201).json({ message: 'Emergency contact added', contact: toJson(contact) });
});

// PUT /api/contacts/:id
exports.updateContact = asyncHandler(async (req, res) => {
  const id = idFrom(req);
  const body = contactSchema.partial().parse(req.body);

  if (Object.keys(body).length === 0) {
    throw new ApiError(400, 'Provide at least one field to update');
  }

  const contact = await EmergencyContact.findOne({
    where: { id, userId: req.user.id },
  });

  if (!contact) throw new ApiError(404, 'Emergency contact not found');

  const changes = { ...body };
  if (body.phone !== undefined) {
    const { phone, linkedUserId } = await resolvePhone(body.phone, req.user);
    const clash = await EmergencyContact.findOne({
      where: { userId: req.user.id, phone, id: { [Op.ne]: id } },
    });
    if (clash) throw new ApiError(409, 'This number is already one of your emergency contacts');
    changes.phone = phone;
    changes.linkedUserId = linkedUserId; // a different number may belong to a different account
  }

  await contact.update(changes);

  res.json({ message: 'Emergency contact updated', contact: toJson(contact) });
});

// DELETE /api/contacts/:id
exports.deleteContact = asyncHandler(async (req, res) => {
  const id = idFrom(req);

  const contact = await EmergencyContact.findOne({
    where: { id, userId: req.user.id },
  });

  if (!contact) throw new ApiError(404, 'Emergency contact not found');

  await contact.destroy();

  res.json({ message: 'Emergency contact deleted' });
});
