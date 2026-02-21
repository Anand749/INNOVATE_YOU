const Administrator = require('../models/Administrator');
const User = require('../models/User');
const Complaint = require('../models/Complaint');
const Department = require('../models/Department');

// ─── Create Department (Super-Admin only) ─────────────────────────────────────
exports.createDepartment = async (req, res, next) => {
    try {
        const { name, code, description, iconClass } = req.body;
        if (!name || !code) return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'name and code required' });

        const existing = await Department.findOne({ code: code.toUpperCase() });
        if (existing) return res.status(409).json({ code: 'CONFLICT', message: 'Department code already exists' });

        const dept = await Department.create({
            name, code: code.toUpperCase(), description, iconClass: iconClass || 'fa-building'
        });
        res.status(201).json({ department: dept });
    } catch (err) {
        next(err);
    }
};

// ─── Create Department Admin (Super-Admin only) ────────────────────────────────
exports.createAdmin = async (req, res, next) => {
    try {
        const {
            email, password, firstName, lastName, mobile,
            departmentId, officeName, city, district, state, taluka,
            coverageGeo, designation, photoUrl
        } = req.body;

        if (!email || !password || !firstName || !lastName || !departmentId) {
            return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'email, password, firstName, lastName, departmentId required' });
        }

        const dept = await Department.findById(departmentId);
        if (!dept) return res.status(404).json({ code: 'NOT_FOUND', message: 'Department not found' });

        // Default coverage: all of Pune district (can be updated)
        const defaultCoverage = coverageGeo || {
            type: 'Polygon',
            coordinates: [[[73.6, 18.3], [74.5, 18.3], [74.5, 18.8], [73.6, 18.8], [73.6, 18.3]]]
        };

        let user = await User.findOne({ email });
        if (!user) {
            user = await User.create({
                firstName, lastName, email, mobile: mobile || '0000000000',
                passwordHash: password,
                city: city || '', district: district || '',
                state: state || 'Maharashtra', taluka: taluka || '',
                photoUrl: photoUrl || null
            });
        }

        // Check if already an admin for this dept
        const existingAdmin = await Administrator.findOne({ userId: user._id, departmentId });
        if (existingAdmin) return res.status(409).json({ code: 'CONFLICT', message: 'User is already an admin for this department' });

        const admin = await Administrator.create({
            userId: user._id,
            departmentId,
            officeName: officeName || `${dept.name} Office`,
            city: city || '', district: district || '',
            state: state || 'Maharashtra', taluka: taluka || '',
            coverageGeo: defaultCoverage,
            role: 'admin',
            designation: designation || 'Department Admin',
            mobile: mobile || '',
            profilePhotoUrl: photoUrl || null
        });

        res.status(201).json({ admin, user: user.toPublic(), department: dept });
    } catch (err) {
        next(err);
    }
};

// ─── Create Officer (Department Admin only) ────────────────────────────────────
exports.createOfficer = async (req, res, next) => {
    try {
        const callerAdmin = req.admin;
        const isSuperAdmin = req.user?.role === 'super-admin';

        if (!callerAdmin && !isSuperAdmin) {
            return res.status(403).json({ code: 'FORBIDDEN', message: 'Only dept admin or super-admin can create officers' });
        }

        // Dept admin can only create officers in their own department
        const departmentId = isSuperAdmin
            ? (req.body.departmentId || callerAdmin?.departmentId)
            : callerAdmin.departmentId;

        if (!departmentId) return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'departmentId required' });

        const {
            email, password, firstName, lastName, mobile,
            officeName, city, district, state, taluka,
            designation, coverageGeo, photoUrl
        } = req.body;

        if (!email || !password || !firstName || !lastName) {
            return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'email, password, firstName, lastName required' });
        }

        const dept = await Department.findById(departmentId);
        if (!dept) return res.status(404).json({ code: 'NOT_FOUND', message: 'Department not found' });

        const defaultCoverage = coverageGeo || {
            type: 'Polygon',
            coordinates: [[[73.6, 18.3], [74.5, 18.3], [74.5, 18.8], [73.6, 18.8], [73.6, 18.3]]]
        };

        let user = await User.findOne({ email });
        if (!user) {
            user = await User.create({
                firstName, lastName, email, mobile: mobile || '0000000000',
                passwordHash: password,
                city: city || '', district: district || '',
                state: state || 'Maharashtra', taluka: taluka || '',
                photoUrl: photoUrl || null
            });
        }

        const existingOfficer = await Administrator.findOne({ userId: user._id });
        if (existingOfficer) return res.status(409).json({ code: 'CONFLICT', message: 'User already has an admin/officer record' });

        const officer = await Administrator.create({
            userId: user._id,
            departmentId,
            officeName: officeName || `${dept.name} Field Office`,
            city: city || '', district: district || '',
            state: state || 'Maharashtra', taluka: taluka || '',
            coverageGeo: defaultCoverage,
            role: 'officer',
            designation: designation || 'Field Officer',
            mobile: mobile || '',
            profilePhotoUrl: photoUrl || null
        });

        res.status(201).json({ officer, user: user.toPublic(), department: dept });
    } catch (err) {
        next(err);
    }
};

// ─── Get Admin's Scoped Complaints ────────────────────────────────────────────
exports.myComplaints = async (req, res, next) => {
    try {
        // Super-admin sees everything
        const isSuperAdmin = req.user?.role === 'super-admin';
        const admin = req.admin;

        if (!admin && !isSuperAdmin) {
            return res.status(403).json({ code: 'FORBIDDEN', message: 'Admin record not found' });
        }

        const { status, priority, sort = 'date', page = 1, limit = 20, assignedToMe } = req.query;

        const filter = {};
        if (!isSuperAdmin && admin) {
            filter.departmentId = admin.departmentId;
            filter.location = { $geoWithin: { $geometry: admin.coverageGeo } };
        }
        // Officer: filter only complaints assigned to this officer
        if (assignedToMe === 'true' && admin) {
            filter.adminAssigneeId = admin._id;
            // Remove geo filter when showing assigned — assigned complaints may extend coverage  
            delete filter.location;
        }
        if (status) filter.status = status;
        if (priority) filter.priority = priority;

        const sortMap = { date: { createdAt: -1 }, upvotes: { upvotes: -1 }, priority: { priorityScore: -1 } };
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const [complaints, total] = await Promise.all([
            Complaint.find(filter)
                .sort(sortMap[sort] || sortMap.date)
                .skip(skip)
                .limit(parseInt(limit))
                .populate('departmentId', 'name code')
                .populate('adminAssigneeId', 'designation officeName')
                .lean(),
            Complaint.countDocuments(filter)
        ]);

        // Always populate reporter info for admin view
        const primaryIds = complaints.filter(c => c.primaryReporter).map(c => c.primaryReporter);
        const users = await User.find({ _id: { $in: primaryIds } }).select('firstName lastName email photoUrl mobile').lean();
        const userMap = Object.fromEntries(users.map(u => [u._id.toString(), u]));

        const enriched = complaints.map(c => {
            const pid = c.primaryReporter?.toString();
            c.reporterInfo = pid && userMap[pid] ? userMap[pid] : null;
            const firstRep = c.reporters?.[0];
            c.reporterName = firstRep?.isAnonymous ? 'Anonymous' : (c.reporterInfo ? `${c.reporterInfo.firstName} ${c.reporterInfo.lastName}` : 'Unknown');
            return c;
        });

        res.json({ complaints: enriched, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
    } catch (err) {
        next(err);
    }
};

// ─── Assign Officer to Complaint ──────────────────────────────────────────────
exports.assign = async (req, res, next) => {
    try {
        const { complaintId } = req.body;
        const officerId = req.params.id;

        const complaint = await Complaint.findById(complaintId);
        if (!complaint) return res.status(404).json({ code: 'NOT_FOUND', message: 'Complaint not found' });

        const officer = await Administrator.findById(officerId);
        if (!officer || officer.role !== 'officer') {
            return res.status(404).json({ code: 'NOT_FOUND', message: 'Officer not found' });
        }

        complaint.adminAssigneeId = officerId;
        complaint.status = 'in_progress';
        complaint.audit.push({
            actorId: req.user._id,
            action: 'assigned_officer',
            details: { officerId, officerUserId: officer.userId }
        });
        await complaint.save();

        res.json({ message: 'Officer assigned', complaintId, officerId });
    } catch (err) {
        next(err);
    }
};

// ─── Get All Admins & Officers ────────────────────────────────────────────────
exports.getAdmins = async (req, res, next) => {
    try {
        const filter = {};
        // Dept admin sees only officers in their dept
        if (req.admin && req.user?.role !== 'super-admin') {
            filter.departmentId = req.admin.departmentId;
        }
        const admins = await Administrator.find(filter)
            .populate('userId', 'firstName lastName email photoUrl')
            .populate('departmentId', 'name code')
            .lean();
        res.json({ admins });
    } catch (err) {
        next(err);
    }
};

// ─── Get Officers in a Department ────────────────────────────────────────────
exports.getDeptOfficers = async (req, res, next) => {
    try {
        const { departmentId } = req.params;
        const officers = await Administrator.find({ departmentId, role: 'officer' })
            .populate('userId', 'firstName lastName email photoUrl')
            .lean();
        res.json({ officers });
    } catch (err) {
        next(err);
    }
};
