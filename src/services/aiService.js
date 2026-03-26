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

module.exports = {
    analyzeResume
};
