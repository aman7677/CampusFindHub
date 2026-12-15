require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const connectDB = require('../config/db');
const Item = require('../models/Item');
const { ensureItemEmbedding } = require('../services/item-ai.service');

(async () => {
  await connectDB();
  const items = await Item.find().select('+embedding +embeddingTextHash +embeddingModel');
  let updated = 0;
  for (const item of items) {
    const before = item.embeddingTextHash;
    await ensureItemEmbedding(item);
    if (item.embeddingTextHash !== before) updated += 1;
  }
  console.log(`Embedding backfill complete: ${updated}/${items.length} reports processed.`);
  process.exit(0);
})().catch((error) => {
  console.error('Embedding backfill failed:', error.message);
  process.exit(1);
});
