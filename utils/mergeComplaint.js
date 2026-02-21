const Complaint = require('../models/Complaint');
const { awardPoints } = require('./points');
const { createNotification } = require('./notifications');

/**
 * Haversine distance between two [lon, lat] coordinate pairs → metres
 */
function haversineDistance([lon1, lat1], [lon2, lat2]) {
    const R = 6371000; // Earth radius in metres
    const toRad = deg => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const MERGE_RADIUS_METRES = 10;

/**
 * Find an existing open complaint within ≤10m of the given location
 * for the same department. Returns the document or null.
 */
async function findNearbyCluster(lon, lat, departmentId) {
    const candidates = await Complaint.find({
        departmentId,
        status: { $in: ['open', 'confirmed', 'in_progress'] },
        location: {
            $near: {
                $geometry: { type: 'Point', coordinates: [lon, lat] },
                $maxDistance: MERGE_RADIUS_METRES
            }
        }
    }).limit(1);

    if (!candidates.length) return null;

    // Double-check with Haversine (MongoDB uses spherical distance; we want exact)
    const candidate = candidates[0];
    const dist = haversineDistance([lon, lat], candidate.location.coordinates);
    return dist <= MERGE_RADIUS_METRES ? candidate : null;
}

/**
 * Check if a specific user already has an open complaint in this cluster.
 */
async function userAlreadyReported(existingComplaint, userId) {
    return existingComplaint.reporters.some(r => r.userId.toString() === userId.toString());
}

/**
 * Merge a new report into an existing complaint.
 * Returns the updated canonical complaint.
 */
async function mergeInto(existingComplaint, newReporter, actorId) {
    existingComplaint.reporters.push(newReporter);
    existingComplaint.duplicateCount += 1;
    existingComplaint.audit.push({
        actorId,
        action: 'merged_report',
        details: { newReporter: newReporter.userId, isAnonymous: newReporter.isAnonymous }
    });
    await existingComplaint.save();
    return existingComplaint;
}

module.exports = { haversineDistance, findNearbyCluster, userAlreadyReported, mergeInto, MERGE_RADIUS_METRES };
