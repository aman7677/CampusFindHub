// controllers/item.controller.js
// Handles CRUD operations for lost and found items

const Item = require('../models/Item');
const Claim = require('../models/Claim');
const mongoose = require('mongoose');
const { assertCloudinaryConfigured, uploadBuffer, deleteImage } = require('../config/cloudinary');
const Notification = require('../models/Notification');
const { ensureItemEmbedding, findPotentialMatches, notifyPotentialMatches, suggestCategory } = require('../services/item-ai.service');

const publicReporterFields = 'name';
const editableItemFields = ['title', 'description', 'category', 'location', 'date', 'image'];

const uploadFiles = async (files = []) => {
  if (!files.length) return [];
  assertCloudinaryConfigured();
  const uploaded = [];
  try {
    for (const file of files) {
      const result = await uploadBuffer(file.buffer, { format: undefined });
      uploaded.push({ url: result.secure_url, publicId: result.public_id });
    }
    return uploaded;
  } catch (error) {
    await Promise.allSettled(uploaded.map((image) => deleteImage(image.publicId)));
    throw error;
  }
};

const removeCloudinaryImages = async (images = []) => {
  await Promise.allSettled(images.map((image) => deleteImage(image.publicId)));
};

// ─── Get All Items ────────────────────────────────────────────────────────────
// GET /api/items?search=&category=&type=&status=
const getAllItems = async (req, res) => {
  try {
    const { search, category, type, status, location, fromDate, toDate } = req.query;

    // Build dynamic filter query
    const filter = {};

    // Search by title or description using case-insensitive regex
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    // Filter by category
    if (category) filter.category = category;

    // Filter by type (lost/found)
    if (type) filter.type = type;

    // Filter by status
    if (status) filter.status = status;
    if (location) filter.location = { $regex: location, $options: 'i' };
    if (fromDate || toDate) {
      filter.date = {};
      if (fromDate) filter.date.$gte = new Date(fromDate);
      if (toDate) filter.date.$lte = new Date(toDate);
    }

    // Fetch items and populate reporter info
    const items = await Item.find(filter)
      .populate('reportedBy', publicReporterFields)
      .sort({ createdAt: -1 }); // Newest first

    res.status(200).json(items);
  } catch (error) {
    console.error('❌ Get all items error:', error.message);
    res.status(500).json({ message: 'Failed to fetch items.' });
  }
};

// ─── Get Item By ID ───────────────────────────────────────────────────────────
// GET /api/items/:id
const getItemById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid item ID.' });
    }

    const item = await Item.findById(req.params.id).populate('reportedBy', publicReporterFields);

    if (!item) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    res.status(200).json(item);
  } catch (error) {
    console.error('❌ Get item by ID error:', error.message);
    res.status(500).json({ message: 'Failed to fetch item.' });
  }
};

// ─── Create Item ──────────────────────────────────────────────────────────────
// POST /api/items (protected)
const createItem = async (req, res) => {
  let uploadedImages = [];
  try {
    const { title, description, category, type, location, date, image } = req.body;

    // Validate required fields
    if (!title || !type || !location) {
      return res.status(400).json({ message: 'Title, type, and location are required.' });
    }

    uploadedImages = await uploadFiles(req.files);
    const finalCategory = category && category !== 'Other'
      ? category
      : await suggestCategory({ title, description });

    const item = await Item.create({
      title,
      description,
      category: finalCategory,
      type,
      location,
      date: date || Date.now(),
      image: uploadedImages[0]?.url || image || null,
      images: uploadedImages,
      reportedBy: req.user.id, // From auth middleware
    });

    await ensureItemEmbedding(item);
    const aiMatches = await findPotentialMatches(item);
    await notifyPotentialMatches(item, aiMatches);

    /* Legacy lightweight matching notifications are retained only as a fallback
       when no vector matches are available. */
    const relatedItems = aiMatches.length ? [] : await Item.find({
      _id: { $ne: item._id },
      type: item.type === 'lost' ? 'found' : 'lost',
      status: 'open',
      $or: [
        { category: item.category },
        { location: { $regex: item.location, $options: 'i' } },
      ],
    }).select('title reportedBy').limit(10);
    await Promise.all(relatedItems.map((related) => Notification.create({
      recipient: related.reportedBy,
      type: 'item_match',
      title: 'Potential item match',
      message: `Your report “${related.title}” may match a new ${item.type} report.`,
      item: item._id,
    })));

    console.log(`📦 New item created: "${item.title}" (${item.type}) by user ${req.user.email}`);

    // Return populated item
    const populated = await Item.findById(item._id).populate('reportedBy', publicReporterFields);

    res.status(201).json(populated);
  } catch (error) {
    await removeCloudinaryImages(uploadedImages);
    console.error('❌ Create item error:', error.message);
    res.status(500).json({ message: 'Failed to create item.' });
  }
};

// ─── Update Item ──────────────────────────────────────────────────────────────
// PUT /api/items/:id (protected — owner or admin only)
const updateItem = async (req, res) => {
  let uploadedImages = [];
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid item ID.' });
    }

    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    // Authorization: only the item owner or admin can update
    const isOwner = item.reportedBy.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to update this item.' });
    }

    uploadedImages = await uploadFiles(req.files);
    let removeImageIds = [];
    try {
      removeImageIds = req.body.removeImageIds ? JSON.parse(req.body.removeImageIds) : [];
    } catch {
      return res.status(400).json({ message: 'removeImageIds must be valid JSON.' });
    }
    if (!Array.isArray(removeImageIds)) {
      return res.status(400).json({ message: 'removeImageIds must be an array.' });
    }

    const removedImages = item.images.filter((image) => removeImageIds.includes(image._id.toString()));
    const remainingImages = item.images.filter((image) => !removeImageIds.includes(image._id.toString()));
    const nextImages = [...remainingImages, ...uploadedImages];

    // Never accept ownership or workflow fields from the client.
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([field]) => editableItemFields.includes(field))
    );
    if (uploadedImages.length || removeImageIds.length) {
      updates.images = nextImages;
      updates.image = nextImages[0]?.url || null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No permitted item fields were provided.' });
    }

    const updatedItem = await Item.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).populate('reportedBy', publicReporterFields);

    await ensureItemEmbedding(updatedItem);

    await removeCloudinaryImages(removedImages);

    console.log(`✏️ Item updated: "${updatedItem.title}" by ${req.user.email}`);

    res.status(200).json(updatedItem);
  } catch (error) {
    await removeCloudinaryImages(uploadedImages);
    console.error('❌ Update item error:', error.message);
    res.status(500).json({ message: 'Failed to update item.' });
  }
};

// ─── Delete Item ──────────────────────────────────────────────────────────────
// DELETE /api/items/:id (protected — owner or admin only)
const deleteItem = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid item ID.' });
    }

    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    // Authorization: only the item owner or admin can delete
    const isOwner = item.reportedBy.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to delete this item.' });
    }

    // Keep claims and the item consistent even if an operation fails.
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await Claim.deleteMany({ item: item._id }, { session });
        await Item.findByIdAndDelete(req.params.id, { session });
      });
    } finally {
      await session.endSession();
    }

    console.log(`🗑️ Item deleted: "${item.title}" by ${req.user.email}`);

    await removeCloudinaryImages(item.images);

    res.status(200).json({ message: 'Item deleted successfully.' });
  } catch (error) {
    console.error('❌ Delete item error:', error.message);
    res.status(500).json({ message: 'Failed to delete item.' });
  }
};

// POST /api/items/:id/images (protected — owner or admin only)
const addItemImages = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid item ID.' });
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to update this item.' });
    }
    if (item.images.length + (req.files?.length || 0) > 5) {
      return res.status(400).json({ message: 'You can store up to 5 images per report.' });
    }
    const uploaded = await uploadFiles(req.files);
    item.images.push(...uploaded);
    item.image = item.images[0]?.url || null;
    await item.save();
    res.status(200).json(item);
  } catch (error) {
    res.status(500).json({ message: 'Failed to upload images.' });
  }
};

// DELETE /api/items/:id/images/:imageId (protected — owner or admin only)
const deleteItemImage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.imageId)) {
      return res.status(400).json({ message: 'Invalid item or image ID.' });
    }
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found.' });
    if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized to update this item.' });
    }
    const image = item.images.id(req.params.imageId);
    if (!image) return res.status(404).json({ message: 'Image not found.' });
    const deletedImage = { publicId: image.publicId };
    item.images.pull(image._id);
    item.image = item.images[0]?.url || null;
    await item.save();
    await removeCloudinaryImages([deletedImage]);
    res.status(200).json(item);
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete image.' });
  }
};

// ─── Update Item Status ───────────────────────────────────────────────────────
// PATCH /api/items/:id/status (protected — owner or admin only)
const updateItemStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const allowedStatuses = ['open', 'closed', 'claimed', 'matched'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        message: `Invalid status. Allowed values are: ${allowedStatuses.join(', ')}`,
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid item ID.' });
    }

    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ message: 'Item not found.' });
    }

    // Authorization: only the item owner or admin can update status
    const isOwner = item.reportedBy.toString() === req.user.id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'Not authorized to change status for this item.' });
    }

    const previousStatus = item.status;
    item.status = status;
    await item.save();

    if (status !== previousStatus) {
      await Notification.create({
        recipient: item.reportedBy,
        type: 'status_changed',
        title: 'Report status updated',
        message: `Your report “${item.title}” is now ${status}.`,
        item: item._id,
      });
    }

    const populated = await Item.findById(item._id).populate('reportedBy', publicReporterFields);

    console.log(`🔄 Item status updated to "${status}": "${item.title}" by ${req.user.email}`);

    res.status(200).json(populated);
  } catch (error) {
    console.error('❌ Update item status error:', error.message);
    res.status(500).json({ message: 'Failed to update item status.' });
  }
};

module.exports = { getAllItems, getItemById, createItem, updateItem, deleteItem, updateItemStatus, addItemImages, deleteItemImage };
