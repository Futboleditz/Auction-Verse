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
        className="fixed bottom-2 left-2 z-[80] border border-[var(--border)] bg-[#0f1722]/95 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.08em] text-[var(--text-muted)] shadow-lg hover:text-white"
      >
        Privacy choices
      </button>
    );
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-[90] mx-auto max-w-2xl border border-[var(--border)] bg-[#0f1722] p-4 shadow-2xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="cookie-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl">
          <h2 id="cookie-title" className="text-sm font-black text-white">Cookie preferences</h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Necessary browser storage keeps AuctionVerse signed in and working. Optional analytics is loaded only if you allow it.
          </p>
          <a href="/cookie-policy/" className="mt-2 inline-block text-xs font-bold text-[var(--accent)] hover:underline">Read Cookie Policy</a>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => choose('denied')} className="min-h-[40px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white">Necessary only</button>
          <button type="button" onClick={() => choose('granted')} className="min-h-[40px] border border-[var(--accent)] bg-[var(--accent)] px-3 text-[10px] font-black uppercase tracking-[0.08em] text-white">Allow analytics</button>
        </div>
      </div>
    </div>
  );
};
