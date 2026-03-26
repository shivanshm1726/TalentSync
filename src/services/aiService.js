const { GoogleGenerativeAI } = require('@google/generative-ai');

/**
 * Analyzes resume and JD using Google Gemini API
 * @param {string} resumeText - Extracted text from resume
 * @param {string} jdText - Job Description text
 * @param {Object} preferences - e.g. { pages: '1', templateName: 'Tech Minimalist' }
 * @returns {Promise<Object>} JSON response from AI
 */
const analyzeResume = async (resumeText, jdText, preferences = {}) => {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY is not defined in the environment variables.');
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    // Use gemini-1.5-flash which is fast and supports JSON natively
    const model = genAI.getGenerativeModel({
        model: 'gemini-2.5-flash',
        generationConfig: {
            responseMimeType: 'application/json',
        }
    });

    let lengthInstruction = "";
    if (preferences.pages === '1') {
        lengthInstruction = "CRITICAL LENGTH CONSTRAINT: The user requested a strictly 1-page resume. To ensure your JSON data fits exactly on 1 printed A4 page, keep it under 350 words total! Max 3 bullet points per role, keep descriptions to 1 line each. Prune any insignificant jobs or projects.";
    } else {
        lengthInstruction = "Length constraint: The user requested a 2-page detailed resume. Provide comprehensive descriptions, extended bullet points (5-6 per role), and highly detailed project scope.";
    }

    const prompt = `
Analyze the following resume against the job description.
Be objective and helpful. Provide constructive feedback.

Return EXACTLY a JSON string with the following schema:
{
    "score": <number between 0 and 100 representing the match percentage>,
    "missing_skills": [<array of specific technical/soft skills missing in the resume but required in JD>],
    "suggestions": [<array of 3-5 actionable sentences to improve the resume>],
    "improved_resume_json": {
        "name": "<candidate name>",
        "contact": "<email | phone | linkedin | location>",
        "summary": "<2-3 sentence extremely powerful professional summary incorporating required skills>",
        "experience": [{"title": "<job title>", "company": "<company name>", "date": "<dates>", "bullets": ["<actionable, metric-driven bullet point>", "..."]}],
        "education": [{"degree": "<degree>", "school": "<school>", "date": "<date>"}],
        "projects": [{"name": "<project title>", "description": "<short description>", "bullets": ["<bullet point>", "..."]}],
        "skills": ["<skill 1>", "<skill 2>"]
    }
}

Job Description:
${jdText}

Resume:
${resumeText}

User Customization Options:
- ${lengthInstruction}
- Industry Style/Template: ${preferences.templateName || 'Standard Tech'}. Specifically adapt the tone, structure, and chosen achievements to reflect the conventions of this industry/role.
`;

    try {
        const result = await model.generateContent(prompt);
        const responseText = result.response.text();
        
        // Parse the JSON. The model is forced to return valid JSON due to responseMimeType
        const parsedJSON = JSON.parse(responseText);
        
        return {
            success: true,
            ...parsedJSON
        };
    } catch (error) {
        console.error('[AIService Error]', error.message);
        throw new Error('AI analysis failed. The model might be overloaded or the text was too long.');
    }
};

/**
 * Answers a user's specific question regarding their resume and JD.
 */
const answerQuestion = async (resumeText, jdText, question) => {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not defined');

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `You are an expert technical recruiter, career coach, and industry professional.
A candidate has provided their resume and a target job description.
They have asked you a specific follow-up question.

Job Description:
${jdText}

Candidate's Resume:
${resumeText}

Question from Candidate:
${question}

Provide a concise, highly strategic, and actionable answer directly addressing their question. Be supportive but objective. 

CRITICAL FORMATTING INSTRUCTION: 
Format your response using ONLY <b>bold text</b>, <i>italic</i>, and <u>underline</u>. 
NEVER use <br>, <p>, <ul>, <li>, or any other HTML tags. 
Use literal newline characters (\n) to break lines. 
For lists, simply use a standard bullet point character (•).
DO NOT use ANY Markdown characters whatsoever. Return clean text with only the authorized tags.`;

    try {
        const result = await model.generateContent(prompt);
        return result.response.text();
    } catch (error) {
        console.error('[AIService Q&A Error]', error.message);
        throw new Error('AI was unable to answer the question.');
    }
};

/**
 * Generates an industry-level cover letter based on the resume and JD.
 */
const generateCoverLetter = async (resumeText, jdText) => {
    if (!process.env.GEMINI_API_KEY) throw new Error('GEMINI_API_KEY is not defined');

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `You are a world-class executive recruiter and technical copywriter.
A candidate has provided their resume and a target job description.
Write a pristine, highly persuasive, and modern industry-standard cover letter for them.

Job Description:
${jdText}

Candidate's Resume:
${resumeText}

Instructions:
1. Write a compelling, narrative-driven cover letter. Avoid dry clichés.
2. Hook the reader immediately by aligning the candidate's top achievement directly with the company's core need (from the JD).
3. Connect the dots: Explain HOW their specific past impact translates to success in this new role.
4. Keep it relatively concise (3-4 paragraphs max).
5. If contact info or company name isn't clear, use placeholders like [Hiring Manager Name] or [Company Name].

CRITICAL FORMATTING INSTRUCTION: 
Format your response using ONLY <b>bold text</b>, <i>italic</i>, and <u>underline</u>. 
NEVER use <br>, <p>, <ul>, <li>, or any other HTML tags. 
Use literal newline characters (\n) to break paragraphs and lines (e.g. use double newlines \\n\\n for paragraph breaks).
DO NOT use ANY Markdown characters whatsoever. Return clean text with only the authorized tags.`;

    try {
        const result = await model.generateContent(prompt);
        return result.response.text();
    } catch (error) {
        console.error('[AIService CL Error]', error.message);
        throw new Error('AI failed to generate the Cover Letter.');
    }
};

module.exports = {
    analyzeResume,
    answerQuestion,
    generateCoverLetter
};
