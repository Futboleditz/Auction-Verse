import { supabase } from './supabase';

type UpcomingPlayer = {
  player_id: string;
  queue_position: number;
  player_name: string;
  player_role: string | null;
  photo_url: string | null;
  club_name: string | null;
};

const PANEL_ID = 'auction-verse-upcoming-four';
let refreshTimer: number | null = null;
let activeLeagueId: string | null = null;

function getLeagueId(): string | null {
  const select = document.querySelector('header select') as HTMLSelectElement | null;
  return select?.value || null;
}

function isAuctionRoomOpen(): boolean {
  const main = document.querySelector('main');
  if (!main) return false;
  return Array.from(main.querySelectorAll('button')).some((button) =>
    (button.textContent || '').trim().toLowerCase().includes('exit room')
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'P';
}

function ensurePanel(): HTMLDivElement | null {
  const main = document.querySelector('main');
  if (!main || !isAuctionRoomOpen()) return null;

  let panel = document.getElementById(PANEL_ID) as HTMLDivElement | null;
  if (panel) return panel;

  panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.className = 'mb-6 border border-[#17305e] bg-[#071a3a] p-4 sm:p-5';
  panel.innerHTML = `
    <div class="mb-3 flex items-center justify-between gap-3">
      <div>
        <div class="text-[11px] font-bold normal-case tracking-normal text-[#29d39c]">Coming Up</div>
        <h2 class="mt-1 text-base font-bold normal-case text-[#f5f8ff]">Upcoming 4 Players</h2>
      </div>
      <div class="text-[11px] font-bold normal-case text-[#8795b2]">Random queue locked for this auction</div>
    </div>
    <div data-upcoming-list class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <div class="col-span-full py-3 text-center text-xs font-bold text-[#8795b2]">Loading upcoming players...</div>
    </div>
  `;

  const firstChild = main.firstElementChild;
  if (firstChild) main.insertBefore(panel, firstChild);
  else main.appendChild(panel);
  return panel;
}

async function refreshPanel() {
  if (!isAuctionRoomOpen()) {
    document.getElementById(PANEL_ID)?.remove();
    activeLeagueId = null;
    return;
  }

  const leagueId = getLeagueId();
  if (!leagueId) return;
  activeLeagueId = leagueId;

  const panel = ensurePanel();
  const list = panel?.querySelector('[data-upcoming-list]') as HTMLDivElement | null;
  if (!list) return;

  const { data, error } = await supabase.rpc('get_upcoming_auction_players', {
    p_league_id: leagueId,
    p_limit: 4,
  });

  if (leagueId !== activeLeagueId) return;

  if (error) {
    list.innerHTML = '<div class="col-span-full py-3 text-center text-xs font-bold text-red-400">Could not load upcoming players.</div>';
    return;
  }

  const players = (data || []) as UpcomingPlayer[];
  if (!players.length) {
    list.innerHTML = '<div class="col-span-full py-3 text-center text-xs font-bold text-[#8795b2]">No upcoming players in the queue.</div>';
    return;
  }

  list.innerHTML = players.map((player, index) => `
    <div class="flex min-w-0 items-center gap-3 border border-[#17305e] bg-[#03122f] p-3">
      <div class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#214575] bg-[#0a1f45] text-xs font-bold text-[#29d39c]">
        ${player.photo_url
          ? `<img src="${player.photo_url}" alt="" class="h-full w-full object-cover" onerror="this.style.display='none';this.parentElement.textContent='${initials(player.player_name)}'" />`
          : initials(player.player_name)}
      </div>
      <div class="min-w-0 flex-1">
        <div class="text-[11px] font-bold normal-case tracking-normal text-[#29d39c]">Next ${index + 1}</div>
        <div class="truncate text-sm font-bold text-[#f5f8ff]">${player.player_name}</div>
        <div class="mt-0.5 truncate text-[11px] font-bold text-[#8795b2]">${player.player_role || 'Player'}${player.club_name ? ` • ${player.club_name}` : ''}</div>
      </div>
    </div>
  `).join('');
}

export function installUpcomingAuctionPanel() {
  const scheduleRefresh = () => {
    window.setTimeout(() => refreshPanel().catch(() => undefined), 50);
  };

  const observer = new MutationObserver(scheduleRefresh);
  observer.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', scheduleRefresh, true);
  document.addEventListener('change', scheduleRefresh, true);

  refreshTimer = window.setInterval(() => refreshPanel().catch(() => undefined), 3000);
  scheduleRefresh();

  return () => {
    observer.disconnect();
    document.removeEventListener('click', scheduleRefresh, true);
    document.removeEventListener('change', scheduleRefresh, true);
    if (refreshTimer !== null) window.clearInterval(refreshTimer);
    document.getElementById(PANEL_ID)?.remove();
  };
}
