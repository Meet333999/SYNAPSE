"use client"

import Image from "next/image"
import { cn } from "@/lib/utils"

interface SynapseLogoProps {
  className?: string
  showFrame?: boolean
}

/**
 * Theme-adaptive SYNAPSE 2.0 brand logo.
 * Automatically displays off-white mark on Dark theme and deep obsidian mark on Light theme.
 */
export function SynapseLogo({ className = "h-9 w-9", showFrame = true }: SynapseLogoProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none",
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
