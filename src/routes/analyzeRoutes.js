const express = require('express');
const router = express.Router();

const { upload } = require('../utils/fileHandler');
const analyzeController = require('../controllers/analyzeController');

/**
 * POST /api/analyze
 * Expects:
 * - multipart/form-data
 * - resume (file)
 * - jdText (text string)
 */
router.post('/analyze', upload.single('resume'), analyzeController.analyzeResume);

module.exports = router;
