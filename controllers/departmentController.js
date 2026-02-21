const Department = require('../models/Department');

exports.list = async (req, res, next) => {
    try {
        const departments = await Department.find().sort({ name: 1 }).lean();
        res.json({ departments });
    } catch (err) {
        next(err);
    }
};

exports.create = async (req, res, next) => {
    try {
        const { name, code, description, iconClass } = req.body;
        const dept = await Department.create({ name, code, description, iconClass });
        res.status(201).json({ department: dept });
    } catch (err) {
        next(err);
    }
};
