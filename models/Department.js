const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, trim: true },
    iconClass: { type: String, default: 'fa-building' }  // FontAwesome class for UI
}, { timestamps: true });

module.exports = mongoose.model('Department', departmentSchema);
