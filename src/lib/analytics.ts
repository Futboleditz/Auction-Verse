export const ANALYTICS_CONSENT_KEY = 'auctionverse.analytics-consent';

type AnalyticsConsent = 'granted' | 'denied' | null;

declare global {
  interface Window {
    dataLayer?: unknown[];
    auctionverseInitializeAnalytics?: () => void;
  }
}

export function getAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

/** The shared head script owns the single, consent-gated Google tag. */
export function initializeAnalytics() {
  if (typeof window === 'undefined') return;
  window.auctionverseInitializeAnalytics?.();
}

export function setAnalyticsConsent(consent: Exclude<AnalyticsConsent, null>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, consent);
  } catch {
    return;
  }
  window.dispatchEvent(new Event('auctionverse:analytics-consent'));
}
