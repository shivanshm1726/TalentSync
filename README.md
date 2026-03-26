# HireLens MVP 🚀

HireLens is an AI-powered resume analyzer with a Node.js + Express backend and a Telegram bot interface. It allows users to upload a resume (PDF/DOCX) and a Job Description, and uses an LLM (Google Gemini) to return a match score, missing skills, improvement suggestions, and optimized resume content.

## Features
- **Telegram Bot Interface:** Simple in-chat guided flow (`/start`, `/analyze`).
- **File Parsing:** Extracts clean text from PDF (`pdf-parse`) and DOCX (`mammoth`).
- **AI Integration:** Uses Google Gemini (free API) forcing JSON-formatted responses for extremely robust and accurate feedback.
- **REST API:** Complete Express.js endpoint (`/api/analyze`) available for generic frontend use.
- **Resilient Fallback:** Simple regex scoring fallback mechanism in case the AI API is rate-limited.
- **Security:** In-memory file processing only. Resumes are NEVER stored on disk.

---

## 🛠️ Prerequisites & Required Free API Keys

You will need **Node.js (v18+)** installed. You also need two free API keys:

1. **Telegram Bot Token (Free)**
   - Open Telegram and search for **@BotFather**, or go to [t.me/BotFather](https://t.me/BotFather).
   - Send the `/newbot` command.
   - Choose a name and a username for your bot.
   - BotFather will give you a token (e.g., `123456:ABC-DEF1234...). Copy this.

2. **Google Gemini API Key (Free tier)**
   - Go to [Google AI Studio](https://aistudio.google.com/app/apikey).
   - Sign in with your Google Account.
   - Click "Create API Key".
   - Copy the generated API key. Gemini 1.5 Flash offers a very generous free tier (15 requests/min) which is more than enough for a flawless MVP!

---

## 🚀 Setup Instructions

1. **Install Dependencies**
   Navigate to the project folder (`hirelens`) and run:
   ```bash
   npm install
   ```

2. **Configure Environment Variables**
   Rename `.env.example` to `.env`. Or simply create a `.env` file in the root directory:
   ```bash
   cp .env.example .env
   ```
   Open the `.env` file and replace the placeholder values with your generated keys:
   ```env
   PORT=3000
   TELEGRAM_BOT_TOKEN=your_botfather_token_here
   GEMINI_API_KEY=your_google_ai_studio_api_key_here
   ```

3. **Start the Applicaiton**
   Run the development server natively:
   ```bash
   npm run dev
   ```
   Or for production:
   ```bash
   npm start
   ```

You should see logs indicating that the server is running on port 3000 and the Telegram Bot has started polling.

---

## 🤖 Using the Telegram Bot

1. Open your built bot in Telegram (by clicking the link BotFather gave you).
2. Tap `/start`.
3. Tap or type `/analyze`.
4. The bot will ask you to upload your resume (PDF or DOCX). Upload it.
5. The bot will then ask you to paste the Job Description. Paste it in.
6. Wait 3-5 seconds while the AI works its magic!
7. Receive a formatted response with your Match Score, Missing Skills, Suggestions, and an Optimized Summary.

---

## 🌐 Using as a REST API (Optional)

If you decide to build a React frontend later, your backend API is fully ready to go:
Endpoint: `POST http://localhost:3000/api/analyze`

**Form-Data Headers Requirements:**
- `resume`: The actual file (PDF/DOCX)
- `jdText`: A string containing the Job Description text.

*Example Response:*
```json
{
  "success": true,
  "score": 85,
  "missing_skills": ["Docker", "Kubernetes"],
  "suggestions": ["Add more cloud metrics", "Describe impact numerically."],
  "improved_resume": "Results-driven Software Engineer with extensive experience in Node.js..."
}
```

Enjoy your MVP! 🚀