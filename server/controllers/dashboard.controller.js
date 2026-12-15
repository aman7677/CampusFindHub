const Item = require('../models/Item');
const Claim = require('../models/Claim');
const Insight = require('../models/Insight');

const getStudentDashboard = async (req, res) => {
  try {
    const ownerFilter = { reportedBy: req.user.id };
    const [lostReports, foundReports, activeReports, successfulRecoveries, pendingClaims, recentReports, recentClaims, ownedItemIds] = await Promise.all([
      Item.countDocuments({ ...ownerFilter, type: 'lost' }),
      Item.countDocuments({ ...ownerFilter, type: 'found' }),
      Item.countDocuments({ ...ownerFilter, status: { $in: ['open', 'matched'] } }),
      Item.countDocuments({ ...ownerFilter, status: { $in: ['claimed', 'closed'] } }),
      Claim.countDocuments({ claimedBy: req.user.id, status: 'pending' }),
      Item.find(ownerFilter).sort({ createdAt: -1 }).limit(5).select('title type status location date image images createdAt'),
      Claim.find({ claimedBy: req.user.id }).sort({ createdAt: -1 }).limit(5).populate('item', 'title type status image images').select('status message createdAt item'),
      Item.find(ownerFilter).select('_id'),
    ]);

    const recentSightings = await Insight.find({ item: { $in: ownedItemIds.map((item) => item._id) } })
      .sort({ createdAt: -1 }).limit(5)
      .populate('item', 'title type')
      .populate('sharedBy', 'name')
      .select('item location seenAt seenTime message image createdAt sharedBy');

    res.status(200).json({
      stats: { lostReports, foundReports, activeReports, successfulRecoveries, pendingClaims },
      recent: { reports: recentReports, claims: recentClaims, sightings: recentSightings },
    });
  } catch (error) {
    console.error('Student dashboard error:', error.message);
    res.status(500).json({ message: 'Failed to load dashboard data.' });
  }
};

module.exports = { getStudentDashboard };
