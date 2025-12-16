import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function cleanInsightTitle(title: string): string {
  return title
    .replace(/\s*[-–—:]\s*\$[\d.,]+[KMBkmb]?\s*(Opportunity|Savings|opportunity|savings)?/gi, '')
    .replace(/\s*\(\$[\d.,]+[KMBkmb]?\)/g, '')
    .trim()
}
