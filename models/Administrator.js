const mongoose = require('mongoose');

const administratorSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    officeName: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    taluka: { type: String, trim: true },
    // GeoJSON Polygon or MultiPolygon defining this admin's operational coverage area
    coverageGeo: {
        type: { type: String, enum: ['Polygon', 'MultiPolygon'], required: true },
        coordinates: { type: mongoose.Schema.Types.Mixed, required: true }
    },
    role: { type: String, enum: ['admin', 'officer'], default: 'admin' },
    designation: { type: String, trim: true },
    mobile: { type: String, trim: true },
    profilePhotoUrl: { type: String, default: null }
}, { timestamps: true });

// 2dsphere index for geo queries
administratorSchema.index({ coverageGeo: '2dsphere' });

module.exports = mongoose.model('Administrator', administratorSchema);
