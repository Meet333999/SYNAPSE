/**
 * Independent Static Demonstration News Dataset for SYNAPSE 2.0
 *
 * IMPORTANT: These are realistic demonstration articles for UI showcase and
 * educational exploration — not verified live news. No external API or AI key
 * is required.
 */

export const NEWS_CATEGORIES = [
  "All",
  "Bitcoin",
  "Ethereum",
  "Altcoins",
  "DeFi",
  "Regulation",
  "Blockchain",
  "Market Analysis",
] as const

export type NewsCategory = Exclude<(typeof NEWS_CATEGORIES)[number], "All">

export interface NewsArticle {
  slug: string
  title: string
  summary: string
  content: string[]
  category: NewsCategory
  author: {
    name: string
    role: string
    initials: string
  }
  publishedAt: string
  readingTimeMinutes: number
  tags: string[]
  featured?: boolean
  accentTone: "slate" | "emerald" | "amber" | "blue" | "violet"
  isDemo: true
}

export const DEMO_NEWS_ARTICLES: NewsArticle[] = [
  {
    slug: "bitcoin-institutional-liquidity-regimes-2026",
    title: "Bitcoin Liquidity Regimes Tighten Around Spot ETF Rebalancing Windows",
    summary:
      "Order-book depth across major spot venues shows tighter spreads during North American market hours as systematic rebalancing desks adjust delta exposure.",
    content: [
      "Market microstructure data across major spot exchanges indicates a measurable shift in how Bitcoin absorbs large institutional order flow. Rather than relying solely on weekend retail momentum, intraday liquidity now clusters around traditional equity market opens and daily settlement windows.",
      "Quantitative desks monitoring 24-hour realized volatility note that changepoints in volatility regimes frequently coincide with quarterly portfolio rebalancing and derivatives expiry clusters. When open interest builds without matching spot volume, short-term mean reversion becomes more pronounced.",
      "For portfolio managers, distinguishing between structural regime transitions and temporary funding-rate dislocations remains critical. Quantitative time-series ensembles and changepoint detectors help separate persistent trend shifts from brief liquidity sweeps.",
    ],
    category: "Bitcoin",
    author: { name: "Elena Vance", role: "Lead Market Structure Analyst", initials: "EV" },
    publishedAt: "2026-12-21T14:30:00Z",
    readingTimeMinutes: 4,
    tags: ["BTC", "Liquidity", "Market Structure", "Volatility"],
    featured: true,
    accentTone: "amber",
    isDemo: true,
  },
  {
    slug: "ethereum-rollup-data-availability-throughput",
    title: "Ethereum Layer-2 Blob Utilization Hits New Efficiency Milestone After Fee Market Tuning",
    summary:
      "Rollup settlement costs stay compressed even as cross-L2 transaction counts climb, reinforcing Ethereum's modular settlement thesis.",
    content: [
      "Rollup networks anchoring state proofs to Ethereum have maintained consistently low calldata and blob settlement fees despite elevated decentralized exchange activity. Fee-market calibration has prevented single-application surges from pricing out smaller L2 ecosystems.",
      "Developers working on shared sequencing and fast finality bridges highlight that predictable L1 data availability fees allow consumer and DeFi protocols to quote tighter execution guarantees.",
      "On-chain analysts tracking ETH staking ratios and validator queue times observe steady institutional participation, keeping liquid staking spreads relatively narrow across major venues.",
    ],
    category: "Ethereum",
    author: { name: "Marcus Chen", role: "Protocol Research Lead", initials: "MC" },
    publishedAt: "2026-12-21T10:15:00Z",
    readingTimeMinutes: 5,
    tags: ["ETH", "Layer-2", "Rollups", "Blobspace"],
    accentTone: "blue",
    isDemo: true,
  },
  {
    slug: "solana-avax-high-throughput-altcoin-rotation",
    title: "High-Throughput Layer-1 Ecosystems Lead Altcoin Volume Share in Q4 Rotation",
    summary:
      "SOL and AVAX spot pairs capture rising relative volume as traders monitor cross-chain stablecoin velocity and validator decentralization.",
    content: [
      "Capital rotation within large-cap altcoins has increasingly favored execution environments with sub-second confirmation times and mature stablecoin rails. Spot volume ratios on SOL/USDT and AVAX/USDT have outpaced broader mid-cap baskets over recent sessions.",
      "Analysts caution, however, that high-beta Layer-1 assets historically amplify both upside breakouts and macro drawdowns. Volatility-adjusted position sizing remains essential when allocating beyond BTC and ETH core positions.",
      "Comparing 24-hour realized range against 7-day average volume helps identify whether price expansion is backed by organic spot participation or leveraged perpetual positioning.",
    ],
    category: "Altcoins",
    author: { name: "Sora Takahashi", role: "Cross-Asset Strategist", initials: "ST" },
    publishedAt: "2026-12-20T18:45:00Z",
    readingTimeMinutes: 4,
    tags: ["SOL", "AVAX", "Altcoins", "Rotation"],
    accentTone: "violet",
    isDemo: true,
  },
  {
    slug: "defi-real-world-yield-treasury-integration",
    title: "DeFi Lending Protocols Expand Tokenized Treasury Collateral Frameworks",
    summary:
      "Overcollateralized money markets introduce tiered risk parameters for short-duration tokenized T-bills alongside crypto-native collateral.",
    content: [
      "Decentralized money markets continue to bridge traditional fixed-income instruments with permissionless liquidity pools. By isolating tokenized treasury vaults from volatile crypto collateral, governance frameworks aim to limit contagion during rapid market drawdowns.",
      "Risk committees emphasize transparent proof-of-reserve attestations, deterministic liquidation thresholds, and conservative oracle heartbeat intervals as prerequisites for institutional DeFi adoption.",
      "Total value locked in hybrid real-world-asset vaults has shown lower churn than incentive-driven yield farms, suggesting stickier capital allocation.",
    ],
    category: "DeFi",
    author: { name: "Priya Nair", role: "DeFi Risk Researcher", initials: "PN" },
    publishedAt: "2026-12-20T11:20:00Z",
    readingTimeMinutes: 5,
    tags: ["DeFi", "RWA", "Lending", "Risk Management"],
    accentTone: "emerald",
    isDemo: true,
  },
  {
    slug: "global-digital-asset-custody-reporting-standards",
    title: "Regulators Publish Harmonized Digital Asset Custody and Reserve Disclosure Guidelines",
    summary:
      "New supervisory guidance outlines segregated wallet accounting, cryptographic liability proofs, and cross-border exchange reporting.",
    content: [
      "Financial regulators across major jurisdictions have released updated technical guidance aimed at standardizing how digital asset custodians segregate client holdings from corporate balance sheets.",
      "The framework encourages periodic cryptographic reserve verification paired with independent financial audits, reducing ambiguity for institutional allocators evaluating counterparty risk.",
      "Market participants generally view clearer custody definitions as constructive for long-term market depth, though compliance timelines vary across regional exchanges.",
    ],
    category: "Regulation",
    author: { name: "David Lindqvist", role: "Regulatory Policy Editor", initials: "DL" },
    publishedAt: "2026-12-19T16:00:00Z",
    readingTimeMinutes: 6,
    tags: ["Regulation", "Custody", "Compliance", "Institutional"],
    accentTone: "slate",
    isDemo: true,
  },
  {
    slug: "zero-knowledge-settlement-interoperability-bridges",
    title: "Zero-Knowledge State Proofs Replace Multisig Assumptions in Cross-Chain Bridges",
    summary:
      "Cryptographic light-client verification reduces reliance on trusted validator committees for cross-ecosystem asset transfers.",
    content: [
      "Cross-chain infrastructure has historically represented one of the largest security surfaces in Web3. Recent deployments of succinct zero-knowledge consensus proofs allow destination chains to verify source-chain finality mathematically rather than trusting external multisigs.",
      "Hardware acceleration and recursive proof aggregation have brought verification latency down to minutes while keeping on-chain verification gas predictable.",
      "Security researchers note that while ZK bridges eliminate committee collusion vectors, smart-contract formal verification and rate-limiting circuit breakers remain mandatory defense layers.",
    ],
    category: "Blockchain",
    author: { name: "Marcus Chen", role: "Protocol Research Lead", initials: "MC" },
    publishedAt: "2026-12-19T09:10:00Z",
    readingTimeMinutes: 5,
    tags: ["Zero-Knowledge", "Bridges", "Security", "Infrastructure"],
    accentTone: "blue",
    isDemo: true,
  },
  {
    slug: "probabilistic-foundation-models-crypto-volatility",
    title: "Why Quantile Intervals Matter More Than Point Forecasts in Crypto Markets",
    summary:
      "Evaluating 10th-to-90th percentile forecast cones alongside PELT changepoint regimes provides clearer risk boundaries than single-price targets.",
    content: [
      "Single-number price predictions frequently mislead traders during periods of fat-tailed crypto volatility. Probabilistic time-series foundation models—such as Amazon's Chronos family—address this by producing full quantile distributions rather than isolated point estimates.",
      "When the spread between the 10th and 90th percentile widens sharply over a 24-hour horizon, it signals elevated uncertainty and regime transition risk—prompting tighter stop-loss discipline or smaller position sizes.",
      "Pairing probabilistic quantile cones with Pruned Exact Linear Time (PELT) structural changepoint detection allows analysts to benchmark whether a forecast assumes regime continuation or faces an imminent volatility shift.",
    ],
    category: "Market Analysis",
    author: { name: "Elena Vance", role: "Lead Market Structure Analyst", initials: "EV" },
    publishedAt: "2026-12-18T15:30:00Z",
    readingTimeMinutes: 6,
    tags: ["Quantiles", "PELT", "Forecasting", "Risk"],
    accentTone: "emerald",
    isDemo: true,
  },
  {
    slug: "xrp-cross-border-liquidity-corridors-review",
    title: "Cross-Border Settlement Corridors Test Programmable Escrow and Real-Time FX Liquidity",
    summary:
      "Payment networks evaluate ledger-based settlement rails to compress T+2 correspondent banking delays into seconds.",
    content: [
      "Enterprise treasury teams exploring cross-border settlement efficiency are testing programmable escrow primitives that settle FX legs atomically without pre-funded nostro accounts.",
      "Liquidity providers emphasize that corridor depth during non-overlapping regional banking hours remains the decisive metric for institutional execution quality.",
    ],
    category: "Altcoins",
    author: { name: "Sora Takahashi", role: "Cross-Asset Strategist", initials: "ST" },
    publishedAt: "2026-12-18T08:00:00Z",
    readingTimeMinutes: 3,
    tags: ["XRP", "Payments", "FX", "Settlement"],
    accentTone: "slate",
    isDemo: true,
  },
  {
    slug: "bitcoin-miner-hashrate-treasury-hedging",
    title: "Public Mining Operators Expand Derivatives Hedging to Smooth Post-Halving Cashflows",
    summary:
      "Energy-flexible mining fleets combine hashrate curtailment with structured options collars to stabilize operating margins.",
    content: [
      "Industrial Bitcoin miners have evolved from passive BTC holders into active energy and treasury managers. By pairing grid-demand-response revenue with structured options collars, operators reduce forced spot selling during hashprice troughs.",
      "Network difficulty adjustments continue to reflect efficient fleet upgrades, keeping hash-rate security resilient across shifting power-cost geographies.",
    ],
    category: "Bitcoin",
    author: { name: "David Lindqvist", role: "Regulatory Policy Editor", initials: "DL" },
    publishedAt: "2026-12-17T13:45:00Z",
    readingTimeMinutes: 4,
    tags: ["BTC", "Mining", "Hashrate", "Hedging"],
    accentTone: "amber",
    isDemo: true,
  },
  {
    slug: "macro-correlations-btc-nasdaq-dollar-index",
    title: "Tracking Rolling 30-Day Correlations Between Crypto Majors and Macro Liquidity",
    summary:
      "Sensitivity to real yields and dollar liquidity continues to shape multi-week crypto trends even as idiosyncratic catalysts drive daily dispersion.",
    content: [
      "Rolling correlation matrices show that while intra-day crypto price action responds to exchange-specific flows, multi-week directionality remains sensitive to global dollar liquidity and real-rate expectations.",
      "Investors constructing diversified crypto portfolios increasingly track correlation spikes across BTC, ETH, and high-beta altcoins, recognizing that diversification benefits compress during acute risk-off episodes.",
    ],
    category: "Market Analysis",
    author: { name: "Priya Nair", role: "DeFi Risk Researcher", initials: "PN" },
    publishedAt: "2026-12-16T17:15:00Z",
    readingTimeMinutes: 5,
    tags: ["Macro", "Correlations", "Portfolio", "Liquidity"],
    accentTone: "violet",
    isDemo: true,
  },
]

export function getAllNews(): NewsArticle[] {
  return [...DEMO_NEWS_ARTICLES].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  )
}

export function getFeaturedNews(): NewsArticle {
  return DEMO_NEWS_ARTICLES.find((a) => a.featured) || DEMO_NEWS_ARTICLES[0]
}

export function filterNewsArticles(
  category: string = "All",
  search: string = ""
): NewsArticle[] {
  const q = search.trim().toLowerCase()
  return getAllNews().filter((article) => {
    if (category !== "All" && article.category.toLowerCase() !== category.toLowerCase()) {
      return false
    }
    if (q) {
      const hay = `${article.title} ${article.summary} ${article.category} ${article.tags.join(" ")} ${article.author.name}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

export function getArticleBySlug(slug: string): NewsArticle | undefined {
  return DEMO_NEWS_ARTICLES.find((a) => a.slug === slug)
}

export function getRelatedArticles(slug: string, limit = 3): NewsArticle[] {
  const current = getArticleBySlug(slug)
  if (!current) return getAllNews().slice(0, limit)

  return getAllNews()
    .filter((a) => a.slug !== slug)
    .sort((a, b) => {
      const aSameCat = a.category === current.category ? 1 : 0
      const bSameCat = b.category === current.category ? 1 : 0
      if (aSameCat !== bSameCat) return bSameCat - aSameCat
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
    })
    .slice(0, limit)
}
