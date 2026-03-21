import { GoogleGenerativeAI } from "@google/generative-ai"

const KEYS = [
  process.env.GEMINI_API_KEY_1 || "",
  process.env.GEMINI_API_KEY_2 || "",
].filter(Boolean)

const MODELS = ["gemini-1.5-flash", "gemini-2.0-flash", "gemini-1.5-pro"]

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Call Gemini with automatic key+model fallback.
 * Tries KEY_1 across all models, then KEY_2 across all models.
 */
export async function callGemini(prompt: string): Promise<string> {
  const validKeys = KEYS.filter(Boolean)
  if (validKeys.length === 0) throw new Error("No Gemini API keys configured")

  let lastErr = "Gemini request failed"
  for (const apiKey of validKeys) {
    const client = new GoogleGenerativeAI(apiKey)
    for (const modelName of MODELS) {
      let attempts = 0
      while (attempts < 3) {
        try {
          const model = client.getGenerativeModel({ model: modelName })
          const result = await model.generateContent(prompt)
          const text = result.response.text()
          if (text?.trim()) return text
          lastErr = `Empty response from ${modelName}`
          break // successful response (but empty), stop retrying this model
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e)
          if (
            msg.includes("429") ||
            msg.includes("quota") ||
            msg.includes("Too Many Requests")
          ) {
            attempts++
            lastErr = msg
            if (attempts < 3) {
              await delay(2000 * attempts) // Wait 2s, then 4s
              continue
            }
            break // Exceeded retries for this model, try next model/key
          }
          lastErr = msg
          if (msg.includes("API_KEY") || msg.includes("invalid")) {
            break // Bad key, don't retry models on this key
          }
          break // Other error, try next model
        }
      }
      // If the key is invalid, skip remaining models for this key
      if (lastErr.includes("API_KEY") || lastErr.includes("invalid")) {
        break
      }
    }
  }
  throw new Error(lastErr)
}

export const analyzePortfolio = async (portfolioData: unknown) => {
  const prompt = `Analyze this crypto portfolio and provide risk evaluation, suggestions for diversification, and general overall insights: ${JSON.stringify(portfolioData)}`
  try {
    return await callGemini(prompt)
  } catch (error) {
    console.error("Gemini analyzePortfolio error:", error)
    return "Failed to analyze portfolio. Please try again later."
  }
}

export const getCryptoSentiment = async (newsHeadline: string) => {
  const prompt = `Classify the sentiment of the following crypto news headline as exactly one of these words: BULLISH, BEARISH, or NEUTRAL. Headline: "${newsHeadline}"`
  try {
    return (await callGemini(prompt)).trim()
  } catch (error) {
    console.error("Gemini getCryptoSentiment error:", error)
    return "NEUTRAL"
  }
}
