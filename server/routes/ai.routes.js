const express = require('express');
const { protect } = require('../middleware/auth.middleware');
const { searchItems, categorizeItem, getMatches, getMyMatches } = require('../controllers/ai.controller');

const router = express.Router();
router.get('/search', searchItems);
router.post('/categorize', protect, categorizeItem);
router.get('/matches/mine', protect, getMyMatches);
router.get('/matches/:id', protect, getMatches);
module.exports = router;
