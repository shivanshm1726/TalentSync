require('dotenv').config();
const express = require('express');
const cors = require('cors');

// Import routes and middleware
const analyzeRoutes = require('./src/routes/analyzeRoutes');
const errorHandler = require('./src/middleware/errorHandler');

// Optional: import the bot to keep it running within the same process
require('./src/bot/telegramBot'); 

const app = express();
const PORT = process.env.PORT || 3000;

// Basic middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check route
app.get('/', (req, res) => {
    res.send('HireLens API is up and running!');
});

// API Routes
app.use('/api', analyzeRoutes);

// Global Error handling middleware
app.use(errorHandler);

// Start Server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
