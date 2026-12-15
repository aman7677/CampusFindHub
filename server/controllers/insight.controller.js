const mongoose = require('mongoose');
const Insight = require('../models/Insight');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const { assertCloudinaryConfigured, uploadBuffer, deleteImage } = require('../config/cloudinary');

const uploadSightingsImage = async (file) => {
  if (!file) return null;
  assertCloudinaryConfigured();
  const result = await uploadBuffer(file.buffer);
  return { url: result.secure_url, publicId: result.public_id };
};

// POST /api/insights
const createInsight = async (req, res) => {
  let uploadedImage = null;
  try {
    const { itemId, location, seenAt, seenTime, message } = req.body;

    if (!itemId || !location || !seenAt || !seenTime || !message) {
      return res.status(400).json({ message: 'Item, location, date, time, and message are required.' });
    }
    if (!mongoose.isValidObjectId(itemId)) {
      return res.status(400).json({ message: 'Invalid item ID.' });
    }

    const item = await Item.findById(itemId);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (item.type !== 'lost' || item.status !== 'open') {
      return res.status(409).json({ message: 'Information can only be shared for open lost-item reports.' });
    }
    if (item.reportedBy.toString() === req.user.id) {
      return res.status(400).json({ message: 'You cannot submit an insight on your own report.' });
    }

    uploadedImage = await uploadSightingsImage(req.files?.[0]);
    const insight = await Insight.create({
      item: itemId,
      sharedBy: req.user.id,
      location,
      seenAt,
      seenTime,
      message,
      image: uploadedImage || undefined,
    });
    await Notification.create({
      recipient: item.reportedBy,
      type: 'sighting_received',
      title: 'New community sighting',
      message: `Someone shared a sighting related to “${item.title}”.`,
      item: item._id,
    });
    const populated = await Insight.findById(insight._id)
      .populate('item', 'title type status')
      .populate('sharedBy', 'name');

    res.status(201).json(populated);
  } catch (error) {
    if (uploadedImage) await deleteImage(uploadedImage.publicId);
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'You have already shared information for this item.' });
    }
    console.error('Insight creation error:', error.message);
    res.status(500).json({ message: 'Failed to share information.' });
  }
};

// GET /api/insights/incoming
const getIncomingInsights = async (req, res) => {
  try {
    const lostItems = await Item.find({ reportedBy: req.user.id, type: 'lost' }).select('_id');
    const itemIds = lostItems.map((item) => item._id);
    const insights = await Insight.find({ item: { $in: itemIds } })
      .populate('item', 'title location status image')
      .populate('sharedBy', 'name email')
      .sort({ createdAt: -1 });
    res.status(200).json(insights);
  } catch (error) {
    console.error('Incoming insights error:', error.message);
    res.status(500).json({ message: 'Failed to fetch incoming information.' });
  }
};

const getSightings = async (req, res) => {
  try {
    const { search, location, itemId } = req.query;
    const filter = {};
    if (itemId) {
      if (!mongoose.isValidObjectId(itemId)) return res.status(400).json({ message: 'Invalid item ID.' });
      filter.item = itemId;
    }
    if (location) filter.location = { $regex: location, $options: 'i' };
    if (search) filter.$or = [
      { message: { $regex: search, $options: 'i' } },
      { location: { $regex: search, $options: 'i' } },
    ];
    const sightings = await Insight.find(filter)
      .populate('item', 'title type status image images location')
      .populate('sharedBy', 'name')
      .sort({ seenAt: -1, createdAt: -1 });
    res.status(200).json(sightings);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch community sightings.' });
  }
};

const getSightingsForItem = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.itemId)) return res.status(400).json({ message: 'Invalid item ID.' });
  const sightings = await Insight.find({ item: req.params.itemId })
    .populate('sharedBy', 'name')
    .sort({ seenAt: -1, createdAt: -1 });
  res.status(200).json(sightings);
};

const updateInsight = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid sighting ID.' });
    const insight = await Insight.findById(req.params.id);
    if (!insight) return res.status(404).json({ message: 'Sighting not found.' });
    if (insight.sharedBy.toString() !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ message: 'You can only edit your own sightings.' });
    const { location, seenAt, seenTime, message } = req.body;
    if (!location || !seenAt || !seenTime || !message) return res.status(400).json({ message: 'Location, date, time, and description are required.' });
    Object.assign(insight, { location, seenAt, seenTime, message });
    if (req.files?.[0]) {
      const nextImage = await uploadSightingsImage(req.files[0]);
      const previousPublicId = insight.image?.publicId;
      insight.image = nextImage;
      if (previousPublicId) await deleteImage(previousPublicId);
    }
    await insight.save();
    res.status(200).json(insight);
  } catch (error) {
    res.status(500).json({ message: 'Failed to update sighting.' });
  }
};

const deleteInsight = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid sighting ID.' });
    const insight = await Insight.findById(req.params.id);
    if (!insight) return res.status(404).json({ message: 'Sighting not found.' });
    if (insight.sharedBy.toString() !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ message: 'You can only delete your own sightings.' });
    await Insight.findByIdAndDelete(insight._id);
    if (insight.image?.publicId) await deleteImage(insight.image.publicId);
    res.status(200).json({ message: 'Sighting deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete sighting.' });
  }
};

module.exports = { createInsight, getIncomingInsights, getSightings, getSightingsForItem, updateInsight, deleteInsight };
