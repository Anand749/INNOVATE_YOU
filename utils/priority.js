/**
 * Auto-suggest complaint priority based on upvotes, age, and category.
 *
 * Formula:
 *   score = (upvotes * 2) + (ageHours > 24 ? 5 : 0) + (ageHours > 72 ? 10 : 0) + emergencyBonus
 *
 * emergencyBonus: electricity/water/hazard departments get +15
 *
 * Thresholds:
 *   score >= 40  → critical
 *   score >= 20  → high
 *   score >= 10  → medium
 *   else         → low
 */
function suggestPriority(upvotes, createdAt, departmentCode = '') {
    const ageHours = (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60);
    const emergencyCodes = ['ELEC', 'WATER', 'HAZARD', 'FIRE'];
    const emergencyBonus = emergencyCodes.includes(departmentCode?.toUpperCase()) ? 15 : 0;

    let score = (upvotes * 2) + emergencyBonus;
    if (ageHours > 24) score += 5;
    if (ageHours > 72) score += 10;

    if (score >= 40) return 'critical';
    if (score >= 20) return 'high';
    if (score >= 10) return 'medium';
    return 'low';
}

module.exports = { suggestPriority };
