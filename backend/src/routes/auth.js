const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const auth = require('../middleware/auth');
const ctrl = require('../controllers/authController');

// Slow down password guessing
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts, try again later' } },
});

router.post('/register', limiter, ctrl.register);
router.post('/login', limiter, ctrl.login);
router.get('/me', auth, ctrl.me);

module.exports = router;
