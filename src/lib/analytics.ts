const GA_MEASUREMENT_ID = 'G-7WZVLNHQFT';
export const ANALYTICS_CONSENT_KEY = 'auctionverse.analytics-consent';

type AnalyticsConsent = 'granted' | 'denied' | null;

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

function gtag(..._args: unknown[]) {
  window.dataLayer = window.dataLayer || [];
  // gtag.js expects an Arguments object, not a plain array.
  // https://developers.google.com/tag-platform/gtagjs
  window.dataLayer.push(arguments);
}

export function getAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === 'undefined') return null;
  const value = window.localStorage.getItem(ANALYTICS_CONSENT_KEY);
  return value === 'granted' || value === 'denied' ? value : null;
}

/**
 * Load Google Analytics only after the user explicitly allows optional analytics.
 * AuctionVerse does not attach account IDs, emails, usernames, league IDs or app PII.
 */
export function initializeAnalytics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (getAnalyticsConsent() !== 'granted') return;

  gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  if (!document.querySelector(`script[data-auctionverse-ga="${GA_MEASUREMENT_ID}"]`)) {
    gtag('js', new Date());
    gtag('config', GA_MEASUREMENT_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
    script.dataset.auctionverseGa = GA_MEASUREMENT_ID;
    document.head.appendChild(script);
  }
}

export function setAnalyticsConsent(consent: Exclude<AnalyticsConsent, null>) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ANALYTICS_CONSENT_KEY, consent);

  gtag('consent', 'update', {
    analytics_storage: consent,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  if (consent === 'granted') initializeAnalytics();
}
