export const getMockPrediction = async (symbol: string) => {
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, 800))

  const trends = ["BULLISH", "BEARISH", "NEUTRAL"]
  const trend = trends[Math.floor(Math.random() * trends.length)]
  const confidence = Math.floor(Math.random() * 40) + 50 // 50-90%

  return {
    symbol,
    predictedTrend: trend,
    confidenceStr: `${confidence}%`,
    timeHorizon: "Mid-term (1-3 months)"
  }
}
