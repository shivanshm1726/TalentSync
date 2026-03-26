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

    // Listen for documents (Resume or JD upload)
    bot.on('document', async (msg) => {
        const chatId = msg.chat.id;
        const session = userSessions.get(chatId);

        if (!session || (session.state !== 'WAITING_RESUME' && session.state !== 'WAITING_JD')) {
            return bot.sendMessage(chatId, `Please send /analyze to start a new analysis session.`);
        }

        const doc = msg.document;
        const mimeType = doc.mime_type;

        if (mimeType !== 'application/pdf' && 
            mimeType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
            mimeType !== 'application/msword'
        ) {
            return bot.sendMessage(chatId, `Oops! I only accept PDF and DOCX files. Please upload a valid document.`);
        }

        try {
            bot.sendMessage(chatId, `Got it! Downloading and reading your document...`);
            
            const fileLink = await bot.getFileLink(doc.file_id);
            const response = await fetch(fileLink);
            const arrayBuffer = await response.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);

            // Fail fast: Extract text immediately!
            const extractedText = await parserService.extractText(buffer, mimeType);
            if (!extractedText || extractedText.trim().length < 20) {
                throw new Error("Could not extract readable text from this file. It may be an image or corrupted.");
            }

            if (session.state === 'WAITING_RESUME') {
                session.resumeText = extractedText;
                session.state = 'WAITING_JD';
                userSessions.set(chatId, session);
                bot.sendMessage(chatId, `Resume successfully read! ✅\n\nNow, please paste the **Job Description** text, OR upload a JD Document (PDF/DOCX):`);
            } else if (session.state === 'WAITING_JD') {
                session.jdText = extractedText;
                session.state = 'WAITING_PAGES';
                userSessions.set(chatId, session);
                askForPages(chatId);
            }

        } catch (error) {
            console.error('[Bot Error Document Fetch/Parse]', error);
            bot.sendMessage(chatId, `❌ **Error reading file:** ${error.message}\n\nPlease try uploading a different, text-based PDF or DOCX file.`);
        }
    });

    // Listen for text messages (Job Description)
    bot.on('text', async (msg) => {
        const chatId = msg.chat.id;
        if (msg.text.startsWith('/')) return; // Ignore commands

        const session = userSessions.get(chatId);

        if (!session || (session.state !== 'WAITING_JD' && session.state !== 'COMPLETED')) {
            return bot.sendMessage(chatId, `To use the bot, please type /analyze.`);
        }

        if (session.state === 'COMPLETED') {
            bot.sendMessage(chatId, `⏳ Thinking...`);
            try {
                let answer = await aiService.answerQuestion(session.resumeText, session.jdText, msg.text);
                
                // Sanitize AI's response against bad HTML
                answer = sanitizeHTML(answer);

                // Send nicely formatted HTML
                await bot.sendMessage(chatId, answer, { parse_mode: 'HTML' });
                return;
            } catch (error) {
                await bot.sendMessage(chatId, `❌ Sorry, I couldn't answer that. (Telegram might have blocked the formatting): ${error.message}`);
                return;
            }
        }

        const jdText = msg.text.trim();

        if (jdText.length < 50) {
            return bot.sendMessage(chatId, `The job description seems a bit too short to analyze. Please paste the full JD or upload it as a file.`);
        }

        // Save JD text
        session.jdText = jdText;
        session.state = 'WAITING_PAGES';
        userSessions.set(chatId, session);
        
        askForPages(chatId);
    });

    // Extracted helper
    function askForPages(chatId) {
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
    }

    // Listen for inline keyboard callbacks
    bot.on('callback_query', async (callbackQuery) => {
        const msg = callbackQuery.message;
        const chatId = msg.chat.id;
        const data = callbackQuery.data; // e.g. 'page_1', 'template_tech'

        const session = userSessions.get(chatId);
        if (!session) {
            return bot.answerCallbackQuery(callbackQuery.id, { text: "Session expired. Please /analyze again.", show_alert: true });
        }

        // Handle Cover Letter Generation
        if (data === 'generate_cl' && session.state === 'COMPLETED') {
            bot.answerCallbackQuery(callbackQuery.id);
            bot.sendMessage(chatId, `⏳ Drafting your industry-level cover letter...`);
            try {
                let coverLetter = await aiService.generateCoverLetter(session.resumeText, session.jdText);
                coverLetter = sanitizeHTML(coverLetter);
                await bot.sendMessage(chatId, coverLetter, { parse_mode: 'HTML' });
            } catch (error) {
                bot.sendMessage(chatId, `❌ Failed to generate cover letter: ${error.message}`);
            }
            return;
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
        let result;
        const preferences = { pages: session.pages, templateName: session.templateName };
        
        try {
            result = await aiService.analyzeResume(session.resumeText, session.jdText, preferences);
        } catch (aiError) {
            console.warn('[Bot] AI service failed, falling back.', aiError);
            result = scoringService.fallbackAnalyze(session.resumeText, session.jdText);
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

        // Instead of cleanup, keep session for Q&A
        session.state = 'COMPLETED';
        userSessions.set(chatId, session);

        const opts = {
            reply_markup: {
                inline_keyboard: [[
                    { text: '📄 Generate Matching Cover Letter', callback_data: 'generate_cl' }
                ]]
            }
        };
        bot.sendMessage(chatId, `🗣️ Feel free to ask me any follow-up questions about your resume or this job description (e.g. "What should I emphasize in my interview?")\n\nOr click below to draft a curated Cover Letter!`, opts);
        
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

    if (data.improved_resume_json) {
        msg += `\n📝 **Your full ATS-Optimized Resume has been generated below as a document!**\n\n`;
    } else {
        msg += `\n⚠️ **Note:** The AI API is currently overloaded. We could only provide a basic analysis. Please try again in a few moments for the full PDF generation!\n\n`;
    }
    msg += `__Type /analyze to scan another resume!__`;
    return msg;
}

// Global HTML sanitizer helper for AI HTML outputs
function sanitizeHTML(text) {
    if (!text) return "";
    return text
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(p|div|ul)>/gi, '\n\n')
        .replace(/<li>/gi, '• ')
        .replace(/<\/li>/gi, '\n')
        .replace(/<\/?h[1-6]>/gi, '\n\n')
        .replace(/&nbsp;/g, ' ')
        .trim();
}

module.exports = bot;
