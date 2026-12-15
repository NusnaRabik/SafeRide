const router = require('express').Router();

router.get('/health', (req, res) =>
  res.json({ status: 'ok', time: new Date().toISOString() })
);

router.use('/auth', require('./auth'));
router.use('/profile', require('./profile'));
router.use('/settings', require('./settings'));
router.use('/incidents', require('./incidents'));
router.use('/contacts', require('./contacts'));
router.use('/devices', require('./devices'));
router.use('/rides', require('./rides'));
router.use('/device-tokens', require('./deviceTokens'));
router.use('/notifications', require('./notifications'));

module.exports = router;
