const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    addressLine1: { type: String, trim: true },
    addressLine2: { type: String, trim: true },
    city: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    taluka: { type: String, trim: true },
    gender: { type: String, enum: ['male', 'female', 'other', null], default: null },
    photoUrl: { type: String, default: null },
    aadharEncrypted: { type: String, default: null }, // AES-256 encrypted; never exposed in API
    points: { type: Number, default: 0 },
    preferAnonymousDefault: { type: Boolean, default: false },
    role: { type: String, enum: ['citizen', 'super-admin'], default: 'citizen' },
    lastSeen: { type: Date, default: Date.now }
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function (next) {
    if (!this.isModified('passwordHash')) return next();
    this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
    next();
});

userSchema.methods.comparePassword = function (plain) {
    return bcrypt.compare(plain, this.passwordHash);
};

// Never expose sensitive fields
userSchema.methods.toPublic = function () {
    const obj = this.toObject();
    delete obj.passwordHash;
    delete obj.aadharEncrypted;
    return obj;
};

module.exports = mongoose.model('User', userSchema);
