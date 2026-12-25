const mockSend = jest.fn();
jest.mock('../src/config/firebase', () => ({ getFirebase: () => ({ getApp: () => ({}) }) }));
jest.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: mockSend }) }));
jest.mock('../src/models', () => ({
  Notification: { findAll: jest.fn() }, DeviceToken: { findAll: jest.fn() }, Incident: { count: jest.fn() },
}));
const { Notification, DeviceToken, Incident } = require('../src/models');
const { sendContactPush } = require('../src/services/contactPush');

test('push uses only the saved recipient and contains no rider or GPS data', async () => {
  const update = jest.fn();
  Notification.findAll.mockResolvedValue([{ recipientUserId: 7, update }]);
  DeviceToken.findAll.mockResolvedValue([{ fcmToken: 'test-only' }]);
  Incident.count.mockResolvedValue(1);
  mockSend.mockResolvedValue({ responses: [{ success: true, messageId: 'ok' }] });
  await sendContactPush(42);
  expect(DeviceToken.findAll).toHaveBeenCalledWith({ where: { userId: 7, platform: 'android' } });
  const message = mockSend.mock.calls[0][0];
  expect(message.tokens).toEqual(['test-only']);
  expect(message.data).toBeUndefined();
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: 'SENT' }));
  Incident.count.mockResolvedValue(0);
  await sendContactPush(42);
  expect(mockSend).toHaveBeenCalledTimes(1);
});
