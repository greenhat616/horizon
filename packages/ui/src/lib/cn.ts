import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Shadcn-style className helper: combines conditional classes via `clsx`
 * and resolves Tailwind CSS v4 utility conflicts via `tailwind-merge`.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
