const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const auth = require('../middleware/auth');
const ctrl = require('../controllers/deviceController');

// Helmet ids are guessable, so slow down anyone trying them one after another
const pairLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many pairing attempts, try again later' } },
});

router.use(auth);

router.get('/', ctrl.getDevices);
router.post('/pair', pairLimiter, ctrl.pairDevice);
router.delete('/:id', ctrl.unpairDevice);

module.exports = router;
