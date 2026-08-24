const GA_MEASUREMENT_ID = 'G-7WZVLNHQFT';

declare global {
  interface Window {
    dataLayer?: unknown[][];
  }
}

/**
 * Load the existing Google Analytics tag without inline JavaScript so the
 * production CSP can keep script execution restricted. AuctionVerse does not
 * attach account IDs, emails, usernames, league IDs, or other app PII to GA.
 */
export function initializeAnalytics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.querySelector(`script[data-auctionverse-ga="${GA_MEASUREMENT_ID}"]`)) return;

  window.dataLayer = window.dataLayer || [];
  const gtag = (...args: unknown[]) => window.dataLayer!.push(args);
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
