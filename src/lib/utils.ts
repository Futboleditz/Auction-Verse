import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Validates if a string is a valid UUID.
 * @param uuid The string to validate.
 * @returns True if valid, false otherwise.
 */
export function isValidUUID(uuid: string): boolean {
  const uuidRegex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  return uuidRegex.test(uuid);
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getSportTerminology(sport: string) {
  const s = (sport || '').toUpperCase();
  return {
    currencyUnit: 'CR',
    leaderTerm: s.includes('BGMI') || s.includes('FREE FIRE') ? 'IGL' : 'Captain',
    subLeaderTerm: s.includes('BGMI') || s.includes('FREE FIRE') ? 'Support' : 'Vice-Captain',
  };
}
