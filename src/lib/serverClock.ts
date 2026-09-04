import { supabase } from './supabase';

const nativeDateNow = Date.now.bind(Date);
let serverOffsetMs = 0;
let patched = false;
let refreshTimer: number | null = null;

async function sampleServerClock() {
  const startedAt = nativeDateNow();
  const { data, error } = await supabase.rpc('auctionverse_server_now_ms');
  const finishedAt = nativeDateNow();

  if (error || data === null || data === undefined) return;

  const serverNowMs = Number(data);
  if (!Number.isFinite(serverNowMs)) return;

  const localMidpoint = (startedAt + finishedAt) / 2;
  serverOffsetMs = serverNowMs - localMidpoint;

  if (!patched) {
    Date.now = () => Math.round(nativeDateNow() + serverOffsetMs);
    patched = true;
  }
}

export function initializeServerClock() {
  void sampleServerClock();

  if (typeof window === 'undefined' || refreshTimer !== null) return;

  refreshTimer = window.setInterval(() => {
    void sampleServerClock();
  }, 60_000);

  const resync = () => { void sampleServerClock(); };
  window.addEventListener('focus', resync);
  window.addEventListener('online', resync);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resync();
  });
}
