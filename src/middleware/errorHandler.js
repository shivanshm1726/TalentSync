/**
 * Custom error handler middleware
 */
const errorHandler = (err, req, res, next) => {
    console.error(`[Error] ${err.message}`);
    
    // Default error status
    let statusCode = 500;
    let message = 'Internal Server Error';

    if (err.message.includes('Invalid file type') || err.message.includes('File too large')) {
        statusCode = 400;
        message = err.message;
    } else if (err.status) {
        statusCode = err.status;
        message = err.message;
    }

    res.status(statusCode).json({
        success: false,
        error: message
    });
};

module.exports = errorHandler;
