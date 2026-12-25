const { Op } = require('sequelize');
const { Incident } = require('../models');
const { escalate, responseWindowSeconds } = require('../services/incidentService');

// Server-side safety net: if the rider has not answered within the response window
// (phone destroyed, no signal, app closed), alert the emergency contacts anyway.
// The database is the source of truth, so this survives a server restart.

let running = false;

// Wake at the actual deadline. The periodic sweep also recovers after a restart.
function scheduleDeadline(incident) {
  const deadline = incident.detectedAt.getTime() + responseWindowSeconds() * 1000;
  const timer = setTimeout(sweep, Math.max(0, deadline - Date.now()));
  timer.unref();
  return timer;
}

async function sweep() {
  if (running) return; // never overlap runs
  running = true;
  try {
    const cutoff = new Date(Date.now() - responseWindowSeconds() * 1000);
    const due = await Incident.findAll({
      where: { status: 'AWAITING_RIDER', detectedAt: { [Op.lte]: cutoff } },
      attributes: ['id'],
      limit: 50,
    });
    for (const { id } of due) {
      const result = await escalate(id, { reason: 'RESPONSE_TIMEOUT', actor: 'SYSTEM' });
      if (result) console.log(`[timer] incident #${id} escalated: no response from rider`);
    }
  } catch (err) {
    console.error('[timer] sweep failed:', err.message);
  } finally {
    running = false;
  }
}

function start() {
  const timer = setInterval(sweep, 1000);
  timer.unref(); // don't keep the process (or tests) alive
  console.log(`Incident timer running (rider response window: ${responseWindowSeconds()}s)`);
  return timer;
}

module.exports = { start, sweep, scheduleDeadline };
