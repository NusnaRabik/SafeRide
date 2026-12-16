const { getMessaging } = require('firebase-admin/messaging');
const { getFirebase } = require('../config/firebase');
const { DeviceToken, Notification, Incident } = require('../models');

// FCM gets only a generic alert. Coordinates require an authenticated detail request.
async function sendContactPush(incidentId) {
  const rows = await Notification.findAll({ where: { incidentId, status: 'QUEUED' } });
  await Promise.all(rows.map(async (row) => {
    const phones = await DeviceToken.findAll({
      where: { userId: row.recipientUserId, platform: 'android' },
    });
    if (!phones.length) return; // Expo Go still receives the in-app alert.
    if (!await Incident.count({ where: { id: incidentId, status: 'NOTIFIED' } })) return;
    const result = await getMessaging(getFirebase().getApp()).sendEachForMulticast({
      tokens: phones.map(p => p.fcmToken),
      notification: { title: 'SafeRide emergency alert', body: 'Open SafeRide to check the rider and latest location.' },
      android: { priority: 'high', ttl: 120000, notification: { channelId: 'emergencies', sound: 'default' } },
    });
    const accepted = result.responses.find(r => r.success);
    await row.update(accepted
      ? { status: 'SENT', sentAt: new Date(), fcmMessageId: accepted.messageId }
      : { status: 'FAILED', error: result.responses[0]?.error?.code || 'FCM rejected message' });
  }));
}

module.exports = { sendContactPush };
