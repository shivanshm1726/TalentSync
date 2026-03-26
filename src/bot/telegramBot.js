const TelegramBot = require('node-telegram-bot-api');
const parserService = require('../services/parserService');
const aiService = require('../services/aiService');
const scoringService = require('../services/scoringService');
const { generatePDF } = require('../utils/pdfGenerator');

// Retrieve token
const token = process.env.TELEGRAM_BOT_TOKEN;

let bot;

if (token && token !== 'your_telegram_bot_token_here') {
    bot = new TelegramBot(token, { polling: true });
    console.log('[Telegram Bot] Started polling...');
} else {
    console.warn('[Telegram Bot] Bot disabled. TELEGRAM_BOT_TOKEN is missing or invalid in .env.');
}

// Simple in-memory state tracking to handle multi-step conversation
const userSessions = new Map();

// Template Dictionary
const TEMPLATES = {
    'template_tech': 'Tech Minimalist (Concise, impact-driven)',
    'template_exec': 'Executive Professional (Leadership, strategy focus)',
    'template_creative': 'Creative & Design (Expressive, visual project focus)',
    'template_academic': 'Academic/Research (Detailed, methodology & publications focus)',
    'template_pm': 'Project Manager (Agile, budgets, timeline focus)',
    'template_sales': 'Sales & Marketing (Aggressive metrics, ROI driven)'
};

if (bot) {
    bot.onText(/\/start/, (msg) => {
        const chatId = msg.chat.id;
        userSessions.delete(chatId); // reset session
        bot.sendMessage(chatId, `Welcome to **HireLens** MVP! 🚀\nI can analyze your resume against a job description and provide helpful AI-driven feedback, plus a tailored document!\n\nType /analyze to begin!`, { parse_mode: 'Markdown' });
    });

    bot.onText(/\/analyze/, (msg) => {
        const chatId = msg.chat.id;
        userSessions.set(chatId, { state: 'WAITING_RESUME' });
        bot.sendMessage(chatId, `Please upload your Resume (PDF or DOCX format).`);
    });

    // Listen for documents (Resume upload)
    bot.on('document', async (msg) => {
        const chatId = msg.chat.id;
        const session = userSessions.get(chatId);

        if (!session || session.state !== 'WAITING_RESUME') {
            return bot.sendMessage(chatId, `Please send /analyze to start a new analysis session.`);
        }

        const doc = msg.document;
        const mimeType = doc.mime_type;

        if (mimeType !== 'application/pdf' && 
            mimeType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
            mimeType !== 'application/msword'
        ) {
            return bot.sendMessage(chatId, `Oops! I only accept PDF and DOCX files. Please upload a valid resume.`);
        }

        try {
            bot.sendMessage(chatId, `Got it! Downloading your resume...`);
            
            // Get file URL from Telegram
            const fileLink = await bot.getFileLink(doc.file_id);
            
            // Fetch the file buffer
            const response = await fetch(fileLink);
            const arrayBuffer = await response.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);

            // Update session state
            session.state = 'WAITING_JD';
            session.resumeBuffer = buffer;
            session.mimetype = mimeType;
            userSessions.set(chatId, session);

            bot.sendMessage(chatId, `Resume received! ✅\n\nNow, please paste the **Job Description** text here:`);

        } catch (error) {
            console.error('[Bot Error Document Fetch]', error);
            userSessions.delete(chatId);
            bot.sendMessage(chatId, `Sorry, an error occurred while downloading your file. Please try /analyze again.`);
        }
    });

    // Listen for text messages (Job Description)
    bot.on('text', async (msg) => {
        const chatId = msg.chat.id;
        if (msg.text.startsWith('/')) return; // Ignore commands

        const session = userSessions.get(chatId);

        if (!session || session.state !== 'WAITING_JD') {
            return bot.sendMessage(chatId, `To use the bot, please type /analyze.`);
        }

        const jdText = msg.text.trim();

        if (jdText.length < 50) {
            return bot.sendMessage(chatId, `The job description seems a bit too short to analyze. Please paste the full JD.`);
        }

        // Save JD text
        session.jdText = jdText;
        session.state = 'WAITING_PAGES';
        userSessions.set(chatId, session);
        
        // Ask for pages length
        const opts = {
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '1 Page (Concise)', callback_data: 'page_1' },
                        { text: '2 Pages (Detailed)', callback_data: 'page_2' }
                    ]
                ]
            }
        };
        bot.sendMessage(chatId, `Got the JD! How many pages should the generated resume target?`, opts);
    });

    // Listen for inline keyboard callbacks
    bot.on('callback_query', async (callbackQuery) => {
        const msg = callbackQuery.message;
        const chatId = msg.chat.id;
        const data = callbackQuery.data; // e.g. 'page_1', 'template_tech'

        const session = userSessions.get(chatId);
        if (!session) {
            return bot.answerCallbackQuery(callbackQuery.id, { text: "Session expired. Please /analyze again.", show_alert: true });
        }

        // Handle Pages Selection
        if (session.state === 'WAITING_PAGES') {
            if (data === 'page_1' || data === 'page_2') {
                session.pages = data === 'page_1' ? '1' : '2';
                session.state = 'WAITING_TEMPLATE';
                userSessions.set(chatId, session);

                // Ask for Templates
                const opts = {
                    reply_markup: {
                        inline_keyboard: [
                            [{ text: 'Tech Minimalist', callback_data: 'template_tech' }],
                            [{ text: 'Executive Professional', callback_data: 'template_exec' }],
                            [{ text: 'Creative & Design', callback_data: 'template_creative' }],
                            [{ text: 'Academic / Research', callback_data: 'template_academic' }],
                            [{ text: 'Project Manager', callback_data: 'template_pm' }],
                            [{ text: 'Sales & Marketing', callback_data: 'template_sales' }]
                        ]
                    }
                };
                // Edit original message to remove old keyboard, or just send a new one
                bot.editMessageText(`Target length: **${session.pages} Page(s)**\n\nNow, select a professional template style:`, {
                    chat_id: chatId,
                    message_id: msg.message_id,
                    parse_mode: 'Markdown'
                });
                bot.sendMessage(chatId, "Select your preferred Template Style:", opts);
                bot.answerCallbackQuery(callbackQuery.id);
            }
        } 
        
        // Handle Template Selection & Fire AI
        else if (session.state === 'WAITING_TEMPLATE') {
            if (TEMPLATES[data]) {
                session.templateName = TEMPLATES[data];
                session.state = 'PROCESSING';
                userSessions.set(chatId, session);

                bot.editMessageText(`Selected Template: **${session.templateName}**`, {
                    chat_id: chatId,
                    message_id: msg.message_id,
                    parse_mode: 'Markdown'
                });
                bot.answerCallbackQuery(callbackQuery.id);

                bot.sendMessage(chatId, `⏳ Analyzing your resume and generating your customized **${session.pages}-page** document... This may take a few seconds!`);

                // Execute the analysis
                executeAnalysis(chatId, session);
            }
        }
    });
}

/**
 * Handle AI logic abstraction to clean up callback query nesting 
 */
async function executeAnalysis(chatId, session) {
    try {
        const resumeText = await parserService.extractText(session.resumeBuffer, session.mimetype);
        
        if (!resumeText) throw new Error("Could not extract any text from the provided resume.");

        let result;
        const preferences = { pages: session.pages, templateName: session.templateName };
        
        try {
            result = await aiService.analyzeResume(resumeText, session.jdText, preferences);
        } catch (aiError) {
            console.warn('[Bot] AI service failed, falling back.');
            result = scoringService.fallbackAnalyze(resumeText, session.jdText);
        }

        const responseText = formatBotResponse(result);
        await bot.sendMessage(chatId, responseText, { parse_mode: 'Markdown' });

        if (result.improved_resume_json) {
            const rawPdf = await generatePDF(result.improved_resume_json, session.templateName);
            const safeBuffer = Buffer.from(rawPdf);

            await bot.sendDocument(chatId, safeBuffer, {
                caption: `Here is your fully tailored ${session.pages}-page, ATS-friendly resume in PDF format! 📄✨`
            }, {
                filename: 'Updated_Resume.pdf',
                contentType: 'application/pdf'
            });
        }

        // Cleanup
        userSessions.delete(chatId);
    } catch (error) {
        console.error('[Bot Error Analysis]', error);
        userSessions.delete(chatId);
        bot.sendMessage(chatId, `❌ An error occurred during analysis: ${error.message}\nPlease try /analyze again.`);
    }
}

function formatBotResponse(data) {
    if (!data.success) return `❌ Analysis failed.`;
    const matchedEmoji = data.score >= 80 ? '🌟' : data.score >= 50 ? '👍' : '⚠️';

    let msg = `📊 **HireLens Analysis Results** 📊\n\n`;
    msg += `**Match Score:** ${matchedEmoji} ${data.score}/100\n\n`;
    msg += `🔍 **Missing Skills:**\n`;
    if (data.missing_skills && data.missing_skills.length > 0) {
        data.missing_skills.forEach(skill => { msg += `• ${skill}\n`; });
    } else { msg += `• Looks good! No major missing skills detected.\n`; }
    
    msg += `\n💡 **Improvement Suggestions:**\n`;
    if (data.suggestions && data.suggestions.length > 0) {
        data.suggestions.forEach(suggestion => { msg += `• ${suggestion}\n`; });
    } else { msg += `• Your resume looks solid as is.\n`; }

    msg += `\n📝 **Your full ATS-Optimized Resume has been generated below as a document!**\n\n`;
    msg += `__Type /analyze to scan another resume!__`;
    return msg;
}

module.exports = bot;
