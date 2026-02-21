const Notification = require('../models/Notification');

async function createNotification(userId, type, payload = {}) {
    try {
        await Notification.create({ userId, type, payload });
    } catch (err) {
        console.error('[Notification] Failed to create:', err.message);
    }
}

module.exports = { createNotification };
