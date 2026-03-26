const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');

/**
 * Parses the uploaded resume file buffer into plain text
 * @param {Buffer} buffer - The file buffer
 * @param {string} mimetype - The file mimetype
 * @returns {Promise<string>} Cleaned extracted text
 */
const extractText = async (buffer, mimetype) => {
    let text = '';

    try {
        if (mimetype === 'application/pdf') {
            const data = await pdfParse(buffer);
            text = data.text;
        } else if (
            mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
            mimetype === 'application/msword'
        ) {
            const result = await mammoth.extractRawText({ buffer: buffer });
            text = result.value;
        } else {
            throw new Error(`Unsupported file type: ${mimetype}`);
        }

        return cleanText(text);
    } catch (error) {
        console.error('[ParserService Error]', error);
        throw new Error('Failed to parse the uploaded file.');
    }
};

/**
 * Helper to clean extracted text
 * removes extra spaces, weird formatting characters
 */
const cleanText = (text) => {
    if (!text) return '';
    return text
        .replace(/\n\s*\n/g, '\n') // remove extra empty lines
        .replace(/[^\x20-\x7E\n]/g, '') // remove non-printable characters
        .trim();
};

module.exports = {
    extractText,
    cleanText
};
