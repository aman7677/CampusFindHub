const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['claim_submitted', 'claim_approved', 'claim_rejected', 'item_match', 'status_changed', 'sighting_received'], required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  claim: { type: mongoose.Schema.Types.ObjectId, ref: 'Claim' },
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item' },
  readAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
