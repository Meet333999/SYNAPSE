"use client"

import { cn } from "@/lib/utils"

/**
 * Pattern 1: Profile Header Skeleton
 * 56px circular avatar + two staggered text lines (40% and 65% width) with 12px vertical gap.
 */
export function ProfileHeaderSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading profile header"
      className={cn("flex items-center gap-4", className)}
    >
      <div
        aria-hidden="true"
        className="skeleton skeleton--circle h-14 w-14"
      />
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        <div
          aria-hidden="true"
          className="skeleton skeleton--text w-[40%]"
        />
        <div
          aria-hidden="true"
          className="skeleton skeleton--text-sm w-[65%]"
        />
      </div>
    </div>
  )
}

const CARD_LINE_PRESETS: Array<[string, string, string]> = [
  ["100%", "80%", "50%"],
  ["100%", "70%", "45%"],
  ["100%", "85%", "55%"],
]

/**
 * Pattern 2: Card Grid Skeleton
 * 3-column responsive grid (collapses to 1 column below 640px).
 * Each card: 16:9 image placeholder + 3 staggered text lines, 14px padding, 12px radius, subtle 1px border.
 */
export function CardGridSkeleton({
  count = 3,
  className,
}: {
  count?: number
  className?: string
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading cards"
      className={cn("grid grid-cols-1 sm:grid-cols-3 gap-4", className)}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const [w1, w2, w3] = CARD_LINE_PRESETS[idx % CARD_LINE_PRESETS.length]
        return (
          <div
            key={idx}
            className="rounded-[12px] p-[14px] flex flex-col gap-3 bg-card"
            style={{ border: "1px solid var(--skeleton-card-border)" }}
          >
            <div aria-hidden="true" className="skeleton skeleton--image" />
            <div className="flex flex-col gap-2.5">
              <div
                aria-hidden="true"
                className="skeleton skeleton--text"
                style={{ width: w1 }}
              />
              <div
                aria-hidden="true"
                className="skeleton skeleton--text"
                style={{ width: w2 }}
              />
              <div
                aria-hidden="true"
                className="skeleton skeleton--text-sm"
                style={{ width: w3 }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

const LIST_ROW_PRESETS: Array<[string, string]> = [
  ["55%", "35%"],
  ["48%", "30%"],
  ["60%", "40%"],
  ["42%", "28%"],
]

/**
 * Pattern 3: Content List Skeleton
 * Rows with 40px circular avatar, two staggered text lines, 14px vertical padding, 1px separator.
 */
export function ContentListSkeleton({
  rows = 4,
  showTrailingMetric = true,
  className,
}: {
  rows?: number
  showTrailingMetric?: boolean
  className?: string
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading content list"
      className={cn("flex flex-col", className)}
    >
      {Array.from({ length: rows }).map((_, idx) => {
        const [w1, w2] = LIST_ROW_PRESETS[idx % LIST_ROW_PRESETS.length]
        return (
          <div
            key={idx}
            className="flex items-center gap-3.5 py-[14px]"
            style={{
              borderBottom:
                idx === rows - 1
                  ? "none"
                  : "1px solid var(--skeleton-card-border)",
            }}
          >
            <div
              aria-hidden="true"
              className="skeleton skeleton--circle h-10 w-10"
            />
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <div
                aria-hidden="true"
                className="skeleton skeleton--text"
                style={{ width: w1 }}
              />
              <div
                aria-hidden="true"
                className="skeleton skeleton--text-sm"
                style={{ width: w2 }}
              />
            </div>
            {showTrailingMetric && (
              <div className="hidden sm:flex items-center gap-3 shrink-0">
                <div
                  aria-hidden="true"
                  className="skeleton skeleton--text w-20"
                />
                <div
                  aria-hidden="true"
                  className="skeleton skeleton--text-sm w-14"
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Composite Financial Workspace Skeleton (KPI strip + Profile + Cards + List)
 */
export function WorkspaceSkeletonScreen({
  rows = 5,
  cards = 3,
}: {
  rows?: number
  cards?: number
}) {
  return (
    <div aria-busy="true" aria-label="Loading workspace" className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((k) => (
          <div key={k} className="surface-card p-5 space-y-3">
            <div aria-hidden="true" className="skeleton skeleton--text-sm w-24" />
            <div aria-hidden="true" className="skeleton skeleton--text h-7 w-32" />
          </div>
        ))}
      </div>

      <CardGridSkeleton count={cards} />

      <div className="surface-card px-5 py-2">
        <ContentListSkeleton rows={rows} />
      </div>
    </div>
  )
}
