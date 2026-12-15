const mongoose = require('mongoose');
const Item = require('../models/Item');
const { embedText, embeddingModel } = require('../config/ai');
const { suggestCategory, vectorSearch, findPotentialMatches, ensureItemEmbedding } = require('../services/item-ai.service');

const searchItems = async (req, res) => {
  const { q, category, location, type, status, fromDate, toDate, limit = 20 } = req.query;
  if (!q || !q.trim()) return res.status(400).json({ message: 'A natural-language search query is required.' });
  try {
    const queryVector = await embedText(`task: search result | query: ${q}`, 'RETRIEVAL_QUERY');
    const results = await vectorSearch(queryVector, { category, type, status, location, fromDate, toDate, limit: Math.min(Number(limit), 50) });
    if (results.length) return res.status(200).json({ mode: 'semantic', model: embeddingModel, results });
    // A newly enabled index can be healthy but contain no embedded legacy reports yet.
    // Return legitimate keyword matches instead of presenting an empty/error screen.
    const fallbackFilter = { $or: [{ title: { $regex: q, $options: 'i' } }, { description: { $regex: q, $options: 'i' } }, { location: { $regex: q, $options: 'i' } }] };
    if (category) fallbackFilter.category = category;
    if (type) fallbackFilter.type = type;
    if (status) fallbackFilter.status = status;
    if (location) fallbackFilter.location = { $regex: location, $options: 'i' };
    const fallbackResults = await Item.find(fallbackFilter).sort({ createdAt: -1 }).limit(Math.min(Number(limit), 50));
    return res.status(200).json({ mode: 'keyword-fallback', warning: 'No indexed semantic matches were found yet.', results: fallbackResults });
  } catch (error) {
    console.warn(`Semantic search unavailable: ${error.message}`);
    const filter = { $or: [{ title: { $regex: q, $options: 'i' } }, { description: { $regex: q, $options: 'i' } }, { location: { $regex: q, $options: 'i' } }] };
    if (category) filter.category = category;
    if (type) filter.type = type;
    if (status) filter.status = status;
    const results = await Item.find(filter).sort({ createdAt: -1 }).limit(Math.min(Number(limit), 50));
    res.status(200).json({ mode: 'keyword-fallback', warning: 'Semantic search is temporarily unavailable.', results });
  }
};

const categorizeItem = async (req, res) => {
  const { title, description } = req.body;
  if (!title?.trim()) return res.status(400).json({ message: 'Item title is required.' });
  res.status(200).json({ category: await suggestCategory({ title, description }) });
};

const getMatches = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid item ID.' });
  const item = await Item.findById(req.params.id).select('+embedding');
  if (!item) return res.status(404).json({ message: 'Item not found.' });
  if (item.reportedBy.toString() !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ message: 'You can only view matches for your own reports.' });
  await ensureItemEmbedding(item);
  const matches = await findPotentialMatches(item);
  res.status(200).json({ itemId: item._id, matches });
};

const getMyMatches = async (req, res) => {
  const items = await Item.find({ reportedBy: req.user.id }).select('+embedding').sort({ createdAt: -1 }).limit(20);
  const grouped = [];
  for (const item of items) {
    await ensureItemEmbedding(item);
    const matches = await findPotentialMatches(item);
    if (matches.length) grouped.push({ item, matches });
  }
  res.status(200).json(grouped);
};

module.exports = { searchItems, categorizeItem, getMatches, getMyMatches };
