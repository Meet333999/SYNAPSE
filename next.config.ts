import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  productionBrowserSourceMaps: false,
  onDemandEntries: {
    // Dispose inactive dev pages quickly to keep Node dev memory low
    maxInactiveAge: 20 * 1000,
    pagesBufferLength: 2,
  },
  experimental: {
    webpackMemoryOptimizations: true,
    preloadEntriesOnStart: false,
    serverSourceMaps: false,
    turbopackFileSystemCacheForDev: false,
    optimizePackageImports: ["lucide-react", "recharts", "framer-motion", "date-fns"],
  },
  webpack: (config, { dev }) => {
    if (dev) {
      // Prevent Webpack file watcher from indexing Python venvs and 500MB+ model weights
      config.watchOptions = {
        ...config.watchOptions,
        ignored: [
          "**/node_modules/**",
          "**/.git/**",
          "**/backend/**",
          "**/.venv/**",
          "**/models/**",
          "**/lightning_logs/**",
        ],
      }
    }
    return config
  },
}

export default nextConfig
