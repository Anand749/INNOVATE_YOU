const mongoose = require('mongoose');

const reporterSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reportedAt: { type: Date, default: Date.now },
    isAnonymous: { type: Boolean, default: false }
}, { _id: false });

const photoSchema = new mongoose.Schema({
    url: { type: String, required: true },
    storageKey: { type: String, required: true },
    thumbUrl: { type: String }
}, { _id: false });

const commentSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now }
}, { _id: true });

const auditSchema = new mongoose.Schema({
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    details: { type: mongoose.Schema.Types.Mixed }
}, { _id: false });

const complaintSchema = new mongoose.Schema({
    reporters: [reporterSchema],
    primaryReporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    // GeoJSON Point [longitude, latitude]
    location: {
        type: { type: String, enum: ['Point'], required: true, default: 'Point' },
        coordinates: { type: [Number], required: true } // [lon, lat]
    },
    photos: [photoSchema],
    status: {
        type: String,
        enum: ['open', 'confirmed', 'in_progress', 'fixed_by_admin', 'validated_by_citizen', 'rejected', 'merged', 'closed'],
        default: 'open'
    },
    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    upvotes: { type: Number, default: 0 },
    upvoters: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    comments: [commentSchema],
    mergedIntoId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    duplicateCount: { type: Number, default: 0 },
    adminAssigneeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Administrator', default: null },
    audit: [auditSchema],
    // Auto-suggested priority score (computed; admin makes final call)
    priorityScore: { type: Number, default: 0 }
}, { timestamps: true });

// 2dsphere index for proximity queries
complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ departmentId: 1, status: 1 });
complaintSchema.index({ upvotes: -1 });
complaintSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Complaint', complaintSchema);
