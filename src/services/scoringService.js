/**
 * Fallback scoring service if AI fails
 * Uses rudimentary keyword matching
 */

const fallbackAnalyze = (resumeText, jdText) => {
    console.log('[ScoringService] Initiating fallback scoring logic');

    const cleanResume = resumeText.toLowerCase();
    const cleanJD = jdText.toLowerCase();

    // Extract potential skills/keywords from JD (words with length > 4)
    // Very basic heuristic for an MVP
    const words = cleanJD.match(/\b[a-z]{4,}\b/g) || [];
    
    // Filter common English stop words
    const stopWords = ['this','that','with','from','your','have','will','must','should','would','could','about','their','what','when','where','which'];
    
    // Deduplicate and filter
    const jdKeywords = [...new Set(words)]
        .filter(word => !stopWords.includes(word))
        .slice(0, 20); // Top 20 keywords roughly

    let matchedCount = 0;
    const missingSkills = [];

    jdKeywords.forEach(keyword => {
        if (cleanResume.includes(keyword)) {
            matchedCount++;
        } else {
            missingSkills.push(keyword);
        }
    });

    const score = Math.round((matchedCount / (jdKeywords.length || 1)) * 100);

    return {
        success: true,
        score: score,
        missing_skills: missingSkills.slice(0, 5),
        suggestions: [
            "Add more specific keywords from the job description.",
            "Make sure your experience highlights the required skills clearly.",
            "This is a fallback analysis. AI service was unavailable."
        ],
        improved_resume: "Fallback mode active. Unable to generate an improved resume without AI."
    };
};

module.exports = {
    fallbackAnalyze
};
