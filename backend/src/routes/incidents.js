const router = require('express').Router();
const auth = require('../middleware/auth');
const ctrl = require('../controllers/incidentController');

// All incident routes require authentication
router.use(auth);

// GET  /api/incidents              rider's incident history
router.get('/', ctrl.getMyIncidents);

// GET  /api/incidents/pending      the alert waiting for the rider's answer, or null   (BEFORE /:id)
router.get('/pending', ctrl.getPending);

// GET  /api/incidents/received     active alerts I received as an emergency contact   (BEFORE /:id)
router.get('/received', ctrl.getReceived);

// POST /api/incidents/sos          manual SOS from the app   (declared BEFORE /:id)
router.post('/sos', ctrl.sos);

// GET  /api/incidents/:id          detail (rider, or a contact who was alerted)
router.get('/:id', ctrl.getIncident);

// POST /api/incidents/:id/cancel   "I'M OK"
router.post('/:id/cancel', ctrl.cancel);

// POST /api/incidents/:id/escalate "SEND SOS NOW" / countdown finished in the app
router.post('/:id/escalate', ctrl.escalate);

// POST /api/incidents/:id/resolve  rider marks it as over
router.post('/:id/resolve', ctrl.resolve);

module.exports = router;
