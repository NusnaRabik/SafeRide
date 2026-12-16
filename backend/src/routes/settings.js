const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/profileController');

router.use(auth);

// GET /api/settings
router.get('/', ctrl.getSettings);

// PUT /api/settings
router.put('/', ctrl.updateSettings);

module.exports = router;
