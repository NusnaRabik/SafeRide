const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/profileController');

router.use(auth);

// GET /api/profile
router.get('/', ctrl.getProfile);

// PUT /api/profile
router.put('/', ctrl.updateProfile);

module.exports = router;
