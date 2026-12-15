
const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/deviceTokenController');

router.use(auth);

router.get('/', ctrl.getTokens);
router.post('/register', ctrl.registerToken);
router.delete('/:id', ctrl.deleteToken);

module.exports = router;
