require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Department = require('../models/Department');
const Administrator = require('../models/Administrator');

async function seed() {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear everything
    await Promise.all([
        User.deleteMany({}),
        Department.deleteMany({}),
        Administrator.deleteMany({})
    ]);
    console.log('🗑️  Cleared all data');

    // Super-admin only — departments and all other accounts created via UI
    const superAdmin = await User.create({
        firstName: 'Super',
        lastName: 'Admin',
        email: process.env.SEED_ADMIN_EMAIL || 'superadmin@civicpulse.in',
        mobile: '9999900000',
        passwordHash: process.env.SEED_ADMIN_PASSWORD || 'Admin@1234',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        taluka: 'Haveli',
        role: 'super-admin'
    });

    console.log('\n🎉 Seed complete!\n');
    console.log('─────────────────────────────────────────');
    console.log('🔑 Super-Admin Login:');
    console.log(`   Email    : ${superAdmin.email}`);
    console.log(`   Password : ${process.env.SEED_ADMIN_PASSWORD || 'Admin@1234'}`);
    console.log('─────────────────────────────────────────');
    console.log('Next steps:');
    console.log('  1. Login as Super-Admin at /admin-login.html');
    console.log('  2. Create departments from the "Departments" tab');
    console.log('  3. Create dept admins from the "Team" tab');
    console.log('─────────────────────────────────────────\n');

    await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
