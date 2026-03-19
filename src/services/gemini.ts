import { GoogleGenerativeAI } from "@google/generative-ai"

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "")

export const getGeminiModel = () => {
  return genAI.getGenerativeModel({ model: "gemini-1.5-pro" })
}

export const analyzePortfolio = async (portfolioData: any) => {
  const model = getGeminiModel()
  const prompt = `Analyze this crypto portfolio and provide risk evaluation, suggestions for diversification, and general overall insights: ${JSON.stringify(portfolioData)}`
  
  try {
    const result = await model.generateContent(prompt)
    return result.response.text()
  } catch (error) {
    console.error("Gemini Analyze Error", error)
    return "Failed to analyze portfolio. Please try again later."
  }
}

export const getCryptoSentiment = async (newsHeadline: string) => {
  const model = getGeminiModel()
  const prompt = `Classify the sentiment of the following crypto news headline as exactly one of these words: BULLISH, BEARISH, or NEUTRAL. Headline: "${newsHeadline}"`
  
  try {
    const result = await model.generateContent(prompt)
    return result.response.text().trim()
  } catch (error) {
    console.error("Gemini Sentiment Error", error)
    return "NEUTRAL"
  }
}
