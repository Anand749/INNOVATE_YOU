const { body, query } = require('express-validator');
const Complaint = require('../models/Complaint');
const Department = require('../models/Department');
const User = require('../models/User');
const { findNearbyCluster, userAlreadyReported, mergeInto } = require('../utils/mergeComplaint');
const { awardPoints, awardResolutionPoints } = require('../utils/points');
const { createNotification } = require('../utils/notifications');
const { suggestPriority } = require('../utils/priority');

// ─── Create Complaint ─────────────────────────────────────────────────────────
exports.createValidation = [
    body('title').trim().notEmpty().withMessage('Title required').isLength({ max: 200 }),
    body('description').trim().notEmpty().withMessage('Description required').isLength({ max: 2000 }),
    body('departmentId').notEmpty().withMessage('Department required'),
    body('location.lat').isFloat({ min: -90, max: 90 }).withMessage('Valid latitude required'),
    body('location.lon').isFloat({ min: -180, max: 180 }).withMessage('Valid longitude required')
];

exports.create = async (req, res, next) => {
    try {
        const { title, description, departmentId, location, photos, anonymous } = req.body;
        const userId = req.user._id;
        const lon = parseFloat(location.lon);
        const lat = parseFloat(location.lat);
        const isAnonymous = Boolean(anonymous ?? req.user.preferAnonymousDefault);

        // Validate department
        const dept = await Department.findById(departmentId);
        if (!dept) return res.status(404).json({ code: 'NOT_FOUND', message: 'Department not found' });

        // Check for existing cluster within ≤10 m
        const existing = await findNearbyCluster(lon, lat, departmentId);

        if (existing) {
            // Check single-user enforcement
            if (await userAlreadyReported(existing, userId)) {
                return res.status(409).json({
                    code: 'ALREADY_REPORTED',
                    message: 'You already have an open complaint in this area',
                    complaintId: existing._id,
                    mergedIntoId: null
                });
            }

            // Merge
            const merged = await mergeInto(existing, { userId, isAnonymous }, userId);
            return res.status(200).json({
                complaintId: merged._id,
                status: merged.status,
                mergedIntoId: null,
                merged: true,
                message: 'Your report has been merged with an existing nearby complaint'
            });
        }

        // Create new complaint
        const photosArr = (photos || []).map(p =>
            typeof p === 'string' ? { url: p, storageKey: p } : p
        );

        const complaint = await Complaint.create({
            reporters: [{ userId, isAnonymous }],
            primaryReporter: userId,
            departmentId,
            title,
            description,
            location: { type: 'Point', coordinates: [lon, lat] },
            photos: photosArr,
            status: 'open',
            priority: suggestPriority(0, new Date(), dept.code),
            audit: [{ actorId: userId, action: 'created', details: { isAnonymous } }]
        });

        // Award +5 points for raising
        await awardPoints(userId, 'RAISE_COMPLAINT', { complaintId: complaint._id });

        res.status(201).json({
            complaintId: complaint._id,
            status: complaint.status,
            mergedIntoId: null,
            suggestedPriority: complaint.priority
        });
    } catch (err) {
        next(err);
    }
};

// ─── Get Complaint Detail ─────────────────────────────────────────────────────
exports.getOne = async (req, res, next) => {
    try {
        const complaint = await Complaint.findById(req.params.id)
            .populate('departmentId', 'name code iconClass')
            .populate('adminAssigneeId', 'designation officeName')
            .lean();

        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        const isAdmin = req.admin || req.user?.role === 'super-admin';

        // Mask anonymous reporters for public view
        if (!isAdmin) {
            complaint.reporters = complaint.reporters.map(r =>
                r.isAnonymous
                    ? { userId: null, reportedAt: r.reportedAt, isAnonymous: true }
                    : r
            );
            // Mask anonymous commenter names if needed (keep user IDs for upvote toggling)
        }

        // Populate reporter user info (non-anonymous only)
        const userIds = complaint.reporters.filter(r => r.userId).map(r => r.userId);
        const users = await User.find({ _id: { $in: userIds } }).select('firstName lastName photoUrl').lean();
        const userMap = Object.fromEntries(users.map(u => [u._id.toString(), u]));

        complaint.reporters = complaint.reporters.map(r => ({
            ...r,
            user: r.userId ? userMap[r.userId.toString()] : null
        }));

        const dept = await Department.findById(complaint.departmentId?._id || complaint.departmentId).lean();
        const suggestedPriority = suggestPriority(complaint.upvotes, complaint.createdAt, dept?.code);

        res.json({ complaint, suggestedPriority });
    } catch (err) {
        next(err);
    }
};

// ─── List Complaints (Public Feed) ───────────────────────────────────────────
exports.list = async (req, res, next) => {
    try {
        const { lat, lon, radius, departmentId, status, sort = 'date', page = 1, limit = 20 } = req.query;

        const filter = {
            // Exclude validated complaints from public feed (still visible in profile)
            status: { $nin: ['validated_by_citizen'] }
        };

        if (departmentId) filter.departmentId = departmentId;

        // If a specific status is requested (e.g. admin filtering), override
        if (status) filter.status = status;

        // Geo filter — use $geoWithin+$centerSphere to avoid $near sort requirement
        if (lat && lon) {
            const radiusMeters = parseInt(radius) || 5000;
            const radiusRadians = radiusMeters / 6378137; // Earth radius in metres
            filter.location = {
                $geoWithin: {
                    $centerSphere: [
                        [parseFloat(lon), parseFloat(lat)],
                        radiusRadians
                    ]
                }
            };
        }

        const sortMap = { date: { createdAt: -1 }, upvotes: { upvotes: -1 }, priority: { priorityScore: -1 } };
        const sortBy = sortMap[sort] || sortMap.date;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [complaints, total] = await Promise.all([
            Complaint.find(filter)
                .sort(sortBy)
                .skip(skip)
                .limit(parseInt(limit))
                .populate('departmentId', 'name code iconClass')
                .lean(),
            Complaint.countDocuments(filter)
        ]);

        // Populate primary reporter name for non-anonymous complaints
        const primaryIds = complaints
            .filter(c => c.primaryReporter && !c.reporters?.[0]?.isAnonymous)
            .map(c => c.primaryReporter);
        const usersArr = await User.find({ _id: { $in: primaryIds } })
            .select('firstName lastName photoUrl').lean();
        const userMap = Object.fromEntries(usersArr.map(u => [u._id.toString(), u]));

        const isAdmin = req.admin || req.user?.role === 'super-admin';
        const safe = complaints.map(c => {
            // Mask anonymous reporters
            if (!isAdmin) {
                c.reporters = c.reporters.map(r =>
                    r.isAnonymous ? { userId: null, reportedAt: r.reportedAt, isAnonymous: true } : r
                );
            }
            // Attach reporter name for display
            const primaryReporter = c.primaryReporter?.toString();
            const firstReporter = c.reporters?.[0];
            if (!firstReporter?.isAnonymous && primaryReporter && userMap[primaryReporter]) {
                c.reporterName = `${userMap[primaryReporter].firstName} ${userMap[primaryReporter].lastName}`;
                c.reporterPhoto = userMap[primaryReporter].photoUrl;
            } else {
                c.reporterName = 'Anonymous';
                c.reporterPhoto = null;
            }
            return c;
        });

        res.json({ complaints: safe, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
    } catch (err) {
        next(err);
    }
};

// ─── Upvote ───────────────────────────────────────────────────────────────────
exports.upvote = async (req, res, next) => {
    try {
        const complaint = await Complaint.findById(req.params.id);
        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        const userId = req.user._id;
        const alreadyVoted = complaint.upvoters.some(id => id.toString() === userId.toString());

        if (alreadyVoted) {
            complaint.upvoters.pull(userId);
            complaint.upvotes = Math.max(0, complaint.upvotes - 1);
        } else {
            complaint.upvoters.push(userId);
            complaint.upvotes += 1;
            // Award +1 point to primary reporter
            await awardPoints(complaint.primaryReporter, 'UPVOTE_RECEIVED', { complaintId: complaint._id });
        }
        await complaint.save();
        res.json({ upvotes: complaint.upvotes, voted: !alreadyVoted });
    } catch (err) {
        next(err);
    }
};

// ─── Comment ──────────────────────────────────────────────────────────────────
exports.comment = async (req, res, next) => {
    try {
        const { text } = req.body;
        if (!text?.trim()) return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Comment text required' });

        const complaint = await Complaint.findById(req.params.id);
        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        complaint.comments.push({ userId: req.user._id, text: text.trim() });
        await complaint.save();

        res.status(201).json({ comment: complaint.comments[complaint.comments.length - 1] });
    } catch (err) {
        next(err);
    }
};

// ─── Status Update (Admin only) ───────────────────────────────────────────────
exports.updateStatus = async (req, res, next) => {
    try {
        const { status, priority, assigneeId, note } = req.body;
        const complaint = await Complaint.findById(req.params.id);
        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        const allowedStatuses = ['confirmed', 'in_progress', 'fixed_by_admin', 'rejected'];
        if (status && !allowedStatuses.includes(status)) {
            return res.status(400).json({ code: 'INVALID_STATUS', message: 'Invalid status transition' });
        }

        if (status) complaint.status = status;
        if (priority) complaint.priority = priority;
        if (assigneeId) complaint.adminAssigneeId = assigneeId;

        complaint.audit.push({
            actorId: req.user._id,
            action: `status_change_to_${status || 'same'}`,
            details: { status, priority, assigneeId, note }
        });

        await complaint.save();

        // Notify primary reporter
        await createNotification(complaint.primaryReporter, 'complaint_status_update', {
            complaintId: complaint._id,
            status,
            note
        });

        res.json({ complaint: { _id: complaint._id, status: complaint.status, priority: complaint.priority } });
    } catch (err) {
        next(err);
    }
};

// ─── Citizen Validates Fix ────────────────────────────────────────────────────
exports.validate = async (req, res, next) => {
    try {
        const complaint = await Complaint.findById(req.params.id);
        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        if (complaint.status !== 'fixed_by_admin') {
            return res.status(400).json({ code: 'INVALID_STATE', message: 'Complaint not marked as fixed yet' });
        }

        // Only reporters can validate
        const isReporter = complaint.reporters.some(r => r.userId.toString() === req.user._id.toString());
        if (!isReporter) {
            return res.status(403).json({ code: 'FORBIDDEN', message: 'Only the original reporters can validate' });
        }

        complaint.status = 'validated_by_citizen';
        complaint.audit.push({ actorId: req.user._id, action: 'citizen_validated', details: {} });
        await complaint.save();

        // Award resolution points
        await awardResolutionPoints(complaint);

        res.json({ message: 'Complaint validated and closed. Points awarded!', status: complaint.status });
    } catch (err) {
        next(err);
    }
};

// ─── Get complaints by user ───────────────────────────────────────────────────
exports.myComplaints = async (req, res, next) => {
    try {
        const userId = req.user._id;
        const complaints = await Complaint.find({ 'reporters.userId': userId })
            .sort({ createdAt: -1 })
            .populate('departmentId', 'name code iconClass')
            .lean();
        res.json({ complaints });
    } catch (err) {
        next(err);
    }
};
