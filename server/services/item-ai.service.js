const crypto = require('crypto');
const Item = require('../models/Item');
const Notification = require('../models/Notification');
const { embedText, generateJson, embeddingModel } = require('../config/ai');

const categoryValues = ['Electronics', 'Books', 'ID Card', 'Keys', 'Bag', 'Clothing', 'Accessories', 'Personal Belongings', 'Education', 'Other'];

const getEmbeddingText = (item) => [
  `title: ${item.title || ''}`,
  `description: ${item.description || ''}`,
  `category: ${item.category || ''}`,
  `type: ${item.type || ''}`,
  `location: ${item.location || ''}`,
  `date: ${item.date ? new Date(item.date).toISOString().slice(0, 10) : ''}`,
].join(' | ');

const hashText = (text) => crypto.createHash('sha256').update(text).digest('hex');

const ensureItemEmbedding = async (item, force = false) => {
  const source = getEmbeddingText(item);
  const textHash = hashText(source);
  if (!force && item.embedding?.length && item.embeddingTextHash === textHash && item.embeddingModel === embeddingModel) return item;
  try {
    const embedding = await embedText(`title: ${item.title || 'none'} | text: ${source}`, 'RETRIEVAL_DOCUMENT');
    item.embedding = embedding;
    item.embeddingTextHash = textHash;
    item.embeddingModel = embeddingModel;
    await item.save();
  } catch (error) {
    console.warn(`AI embedding skipped for item ${item._id}: ${error.message}`);
  }
  return item;
};

const suggestCategory = async ({ title, description }) => {
  try {
    const result = await generateJson(`Classify this lost-and-found item into exactly one category from this list: ${categoryValues.join(', ')}. Return JSON only in the form {"category":"..."}. Item title: ${title}. Description: ${description || ''}`);
    return categoryValues.includes(result.category) ? result.category : 'Other';
  } catch (error) {
    console.warn(`AI category suggestion unavailable: ${error.message}`);
    return 'Other';
  }
};

const buildVectorFilter = ({ type, category, status, fromDate, toDate } = {}) => {
  const filters = [];
  if (type) filters.push({ type });
  if (category) filters.push({ category });
  if (status) filters.push({ status });
  if (fromDate || toDate) {
    const date = {};
    if (fromDate) date.$gte = new Date(fromDate);
    if (toDate) date.$lte = new Date(toDate);
    filters.push({ date });
  }
  if (!filters.length) return undefined;
  return filters.length === 1 ? filters[0] : { $and: filters };
};

const vectorSearch = async (queryVector, options = {}) => {
  const vectorStage = {
    index: process.env.MONGODB_VECTOR_INDEX || 'item_embedding_index',
    path: 'embedding',
    queryVector,
    numCandidates: Math.max(Number(options.numCandidates || 100), Number(options.limit || 10) * 20),
    limit: Number(options.limit || 10),
  };
  const filter = buildVectorFilter(options);
  if (filter) vectorStage.filter = filter;
  const pipeline = [
    { $vectorSearch: vectorStage },
    { $project: { title: 1, description: 1, category: 1, type: 1, location: 1, date: 1, status: 1, image: 1, images: 1, reportedBy: 1, createdAt: 1, score: { $meta: 'vectorSearchScore' } } },
  ];
  if (options.location) pipeline.push({ $match: { location: { $regex: options.location, $options: 'i' } } });
  return Item.aggregate(pipeline);
};

const findPotentialMatches = async (item) => {
  if (!item.embedding?.length) return [];
  try {
    return await vectorSearch(item.embedding, {
      type: item.type === 'lost' ? 'found' : 'lost',
      status: 'open',
      limit: 10,
    });
  } catch (error) {
    console.warn(`Vector matching unavailable for item ${item._id}: ${error.message}`);
    return [];
  }
};

const notifyPotentialMatches = async (item, matches) => {
  for (const match of matches) {
    if (!match.reportedBy || String(match.reportedBy) === String(item.reportedBy)) continue;
    await Notification.updateOne(
      { recipient: match.reportedBy, item: item._id, type: 'item_match' },
      { $setOnInsert: { title: 'AI potential match', message: `“${item.title}” may match your report “${match.title}”.`, recipient: match.reportedBy, item: item._id, type: 'item_match' } },
      { upsert: true }
    );
  }
};

module.exports = { getEmbeddingText, ensureItemEmbedding, suggestCategory, vectorSearch, findPotentialMatches, notifyPotentialMatches };
