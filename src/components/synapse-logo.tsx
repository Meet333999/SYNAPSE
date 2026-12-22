"use client"

import Image from "next/image"
import { cn } from "@/lib/utils"

interface SynapseLogoProps {
  className?: string
  showFrame?: boolean
}

/**
 * Theme-adaptive transparent SYNAPSE 2.0 brand logo.
 * Automatically displays off-white transparent mark on Dark theme and
 * deep obsidian transparent mark on Light theme, with no background box.
 */
export function SynapseLogo({ className = "h-9 w-9", showFrame = false }: SynapseLogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-visible select-none bg-transparent",
        showFrame && "rounded-xl border border-border bg-card p-1.5 shadow-xs",
        className
      )}
    >
      <Image
        src="/brand/logo-light.png"
        alt="SYNAPSE 2.0"
        width={64}
        height={64}
        priority
        className="h-full w-full object-contain logo-dark-only"
      />
      <Image
        src="/brand/logo-dark.png"
        alt="SYNAPSE 2.0"
        width={64}
        height={64}
        priority
        className="h-full w-full object-contain logo-light-only"
      />
    </span>
  )
}
