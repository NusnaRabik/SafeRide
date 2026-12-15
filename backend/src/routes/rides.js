
const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/rideController');

router.use(auth);

router.get('/', ctrl.getRides);
router.get('/active', ctrl.getActiveRide);
router.post('/start', ctrl.startRide);
router.post('/:id/end', ctrl.endRide);

module.exports = router;
