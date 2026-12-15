const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const { createInsight, getIncomingInsights, getSightings, getSightingsForItem, updateInsight, deleteInsight } = require('../controllers/insight.controller');
const { uploadImages, handleUploadError } = require('../middleware/upload.middleware');

const router = express.Router();

router.get('/incoming', protect, getIncomingInsights);
router.get('/item/:itemId', getSightingsForItem);
router.get('/', getSightings);
router.post('/', protect, uploadImages, handleUploadError, createInsight);
router.put('/:id', protect, uploadImages, handleUploadError, updateInsight);
router.delete('/:id', protect, deleteInsight);

module.exports = router;
