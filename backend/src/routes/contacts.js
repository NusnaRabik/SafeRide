
const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/contactController');

// All contact routes require authentication
router.use(auth);

// GET /api/contacts
router.get('/', ctrl.getContacts);

// POST /api/contacts
router.post('/', ctrl.createContact);

// PUT /api/contacts/:id
router.put('/:id', ctrl.updateContact);

// DELETE /api/contacts/:id
router.delete('/:id', ctrl.deleteContact);

module.exports = router;
