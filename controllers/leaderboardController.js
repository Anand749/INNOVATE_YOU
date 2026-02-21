const User = require('../models/User');
const Complaint = require('../models/Complaint');

// ─── Get Leaderboard ──────────────────────────────────────────────────────────
// Scope: taluka | district | state
exports.getLeaderboard = async (req, res, next) => {
    try {
        const { scope = 'district', areaId, limit = 50 } = req.query;

        const fieldMap = { taluka: 'taluka', district: 'district', state: 'state' };
        const field = fieldMap[scope];
        if (!field) {
            return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'scope must be taluka|district|state' });
        }

        const filter = areaId ? { [field]: areaId } : {};
        const users = await User.find(filter)
            .select('firstName lastName points city district state taluka photoUrl')
            .sort({ points: -1 })
            .limit(parseInt(limit))
            .lean();

        const ranked = users.map((u, i) => ({ rank: i + 1, ...u }));
        res.json({ leaderboard: ranked, scope, areaId });
    } catch (err) {
        next(err);
    }
};

// ─── Get Feed ─────────────────────────────────────────────────────────────────
exports.getFeed = async (req, res, next) => {
    try {
        const { scope, areaId, sort = 'date', page = 1, limit = 20, departmentId, status } = req.query;

        // If scope/areaId is specified, find users in that area and filter by their complaints
        const filter = {};
        if (departmentId) filter.departmentId = departmentId;
        if (status) filter.status = status;

        // For geo-based feed, we rely on complaint location matching user area
        // Simple approach: filter complaints whose primary reporter is in the area
        if (scope && areaId) {
            const fieldMap = { taluka: 'taluka', district: 'district', state: 'state' };
            const field = fieldMap[scope];
            if (field) {
                const userIds = await User.distinct('_id', { [field]: areaId });
                filter.primaryReporter = { $in: userIds };
            }
        }

        const sortMap = {
            date: { createdAt: -1 },
            upvotes: { upvotes: -1 },
            priority: { priority: -1 }
        };
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [complaints, total] = await Promise.all([
            Complaint.find(filter)
                .sort(sortMap[sort] || sortMap.date)
                .skip(skip)
                .limit(parseInt(limit))
                .populate('departmentId', 'name code iconClass')
                .lean(),
            Complaint.countDocuments(filter)
        ]);

        // Mask anonymous reporters
        const safe = complaints.map(c => ({
            ...c,
            reporters: c.reporters.map(r =>
                r.isAnonymous ? { userId: null, reportedAt: r.reportedAt, isAnonymous: true } : r
            )
        }));

        res.json({ feed: safe, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
    } catch (err) {
        next(err);
    }
};
