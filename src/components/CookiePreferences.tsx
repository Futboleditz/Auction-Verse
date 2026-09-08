import React, { useEffect, useState } from 'react';
import { getAnalyticsConsent, setAnalyticsConsent } from '../lib/analytics';

export const CookiePreferences: React.FC = () => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (getAnalyticsConsent() === null) setOpen(true);

    const openPreferences = () => setOpen(true);
    window.addEventListener('auctionverse:open-cookie-preferences', openPreferences);

    const params = new URLSearchParams(window.location.search);
    if (params.get('cookie-preferences') === '1') setOpen(true);

    return () => window.removeEventListener('auctionverse:open-cookie-preferences', openPreferences);
  }, []);

  const choose = (value: 'granted' | 'denied') => {
    setAnalyticsConsent(value);
    setOpen(false);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-2 left-2 z-[80] border border-[var(--border)] bg-[#03122f]/95 px-2.5 py-1.5 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)] shadow-lg hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"
      >
        Privacy choices
      </button>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-2xl border border-[var(--border)] bg-[#03122f] p-4 shadow-2xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="cookie-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl">
          <h2 id="cookie-title" className="text-white av-card-title">Cookie preferences</h2>
          <p className="mt-1 text-[var(--text-secondary)] text-[13px] leading-6">
            Necessary browser storage keeps AuctionVerse signed in and working. Optional analytics is loaded only if you allow it.
          </p>
          <a href="/cookie-policy/" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] hover:underline">Read Cookie Policy</a>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => choose('denied')} className="min-h-[40px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[11px] font-bold normal-case tracking-normal text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Necessary only</button>
          <button type="button" onClick={() => choose('granted')} className="min-h-[40px] border border-[var(--accent)] bg-[var(--accent)] px-3 text-[11px] normal-case tracking-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]">Allow analytics</button>
        </div>
      </div>
    </div>
  );
};
