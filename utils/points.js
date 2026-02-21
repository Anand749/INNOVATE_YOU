const User = require('../models/User');
const Notification = require('../models/Notification');

const POINTS = {
    RAISE_COMPLAINT: 5,
    COMPLAINT_RESOLVED_REPORTER: 10,
    COMPLAINT_RESOLVED_ADMIN: 10,
    UPVOTE_RECEIVED: 1
};

/**
 * Award points to a user and create a notification.
 */
async function awardPoints(userId, eventType, payload = {}) {
    const pts = POINTS[eventType];
    if (!pts) return;

    await User.findByIdAndUpdate(userId, { $inc: { points: pts } });

    await Notification.create({
        userId,
        type: 'points_awarded',
        payload: { event: eventType, points: pts, ...payload }
    });
}

/**
 * Award resolution points to complaint reporters (proportionally for merged) and admin.
 */
async function awardResolutionPoints(complaint) {
    const reporters = complaint.reporters;
    if (!reporters.length) return;

    // Each reporter gets equal share (minimum 1 point each)
    const perReporter = Math.max(1, Math.floor(POINTS.COMPLAINT_RESOLVED_REPORTER / reporters.length));

    for (const r of reporters) {
        await awardPoints(r.userId, null, {});
        await User.findByIdAndUpdate(r.userId, { $inc: { points: perReporter } });
        await Notification.create({
            userId: r.userId,
            type: 'points_awarded',
            payload: { event: 'COMPLAINT_RESOLVED_REPORTER', points: perReporter, complaintId: complaint._id }
        });
    }

    // Award admin/officer
    if (complaint.adminAssigneeId) {
        const Administrator = require('../models/Administrator');
        const admin = await Administrator.findById(complaint.adminAssigneeId);
        if (admin) {
            await User.findByIdAndUpdate(admin.userId, { $inc: { points: POINTS.COMPLAINT_RESOLVED_ADMIN } });
            await Notification.create({
                userId: admin.userId,
                type: 'points_awarded',
                payload: { event: 'COMPLAINT_RESOLVED_ADMIN', points: POINTS.COMPLAINT_RESOLVED_ADMIN, complaintId: complaint._id }
            });
        }
    }
}

module.exports = { awardPoints, awardResolutionPoints, POINTS };
