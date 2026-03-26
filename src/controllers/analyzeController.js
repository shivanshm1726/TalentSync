const parserService = require('../services/parserService');
const aiService = require('../services/aiService');
const scoringService = require('../services/scoringService');

/**
 * Validates request payload
 */
const validateInput = (req) => {
    if (!req.file) {
        throw { status: 400, message: 'Resume file is required.' };
    }
    if (!req.body.jdText || req.body.jdText.trim() === '') {
        throw { status: 400, message: 'Job description text is required.' };
    }
};

/**
 * Controller to handle resume analysis 
 */
const analyzeResume = async (req, res, next) => {
    try {
        validateInput(req);

        const resumeFile = req.file;
        const jdText = req.body.jdText.trim();
        const preferences = {
            pages: req.body.pages || '1',
            templateName: req.body.templateName || 'Standard'
        };

        // 1. Extract text from the uploaded PDF or DOCX
        const resumeText = await parserService.extractText(resumeFile.buffer, resumeFile.mimetype);
        
        if (!resumeText) {
            throw { status: 400, message: 'Failed to extract text from the resume. Is the file empty or protected?' };
        }

        let result;
        
        try {
            // 2. Try the primary AI logic
            result = await aiService.analyzeResume(resumeText, jdText, preferences);
        } catch (aiError) {
            console.warn('[Controller Warning] AI Service failed. Falling back to simple scoring logic.', aiError.message);
            // 3. Optional: Fallback scoring logic if AI fails
            result = scoringService.fallbackAnalyze(resumeText, jdText);
        }

        // Return structured JSON
        return res.status(200).json(result);

    } catch (error) {
        next(error); // Passes the error to global error handler
    }
};

module.exports = {
    analyzeResume
};
