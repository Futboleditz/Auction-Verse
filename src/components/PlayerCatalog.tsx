import React, { useMemo, useState } from 'react';
import { Gavel, Search, Shield, SlidersHorizontal } from 'lucide-react';
import { Player } from '../types';

interface PlayerCatalogProps {
  players: Player[];
  onNominatePlayer: (playerId: string) => void;
  setCurrentTab: (tab: string) => void;
}

export const PlayerCatalog: React.FC<PlayerCatalogProps> = ({ players, onNominatePlayer, setCurrentTab }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [clubFilter, setClubFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const clubs = useMemo(
    () => Array.from(new Set(players.map((player) => player.realTeam).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [players],
  );
  const roles = useMemo(() => Array.from(new Set(players.map((player) => player.role).filter(Boolean))), [players]);

  const filteredPlayers = useMemo(() => players.filter((player) => {
    const query = searchTerm.trim().toLowerCase();
    const matchesSearch = !query || player.name.toLowerCase().includes(query) || player.realTeam.toLowerCase().includes(query);
    const matchesClub = clubFilter === 'ALL' || player.realTeam === clubFilter;
    const matchesRole = roleFilter === 'ALL' || player.role === roleFilter;
    const matchesStatus = statusFilter === 'ALL' || player.status === statusFilter;
    return matchesSearch && matchesClub && matchesRole && matchesStatus;
  }), [players, searchTerm, clubFilter, roleFilter, statusFilter]);

  const clearFilters = () => {
    setSearchTerm('');
    setClubFilter('ALL');
    setRoleFilter('ALL');
    setStatusFilter('ALL');
  };

  return (
    <div className="space-y-5">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">
              <Shield className="h-3.5 w-3.5" /> Player pool
            </div>
            <h2 className="mt-2 text-white av-card-title">Find players by club first.</h2>
            <p className="mt-2 max-w-2xl text-[var(--text-secondary)] text-[13px] leading-6">
              Pick a club, narrow by position, then search the player you need. This same filtering pattern is used across AuctionVerse player selection.
            </p>
          </div>
          <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">
            {filteredPlayers.length} of {players.length} players
          </div>
        </div>
      </section>

      <section className="border border-[var(--border)] bg-[var(--main-surface)] p-4 sm:p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-white">
            <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" /> Filters
          </div>
          <button type="button" onClick={clearFilters} className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">Clear</button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr]">
          <label className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search player..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="min-h-[44px] w-full border border-[var(--border)] bg-[var(--secondary-surface)] pl-9 pr-3 text-sm font-semibold text-white outline-none focus:border-[var(--accent)]/60 focus:border-[#29d39c]"
            />
          </label>

          <select value={clubFilter} onChange={(event) => setClubFilter(event.target.value)} className="min-h-[44px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-sm font-bold text-white outline-none focus:border-[var(--accent)]/60 focus:border-[#29d39c]">
            <option value="ALL">All Clubs</option>
            {clubs.map((club) => <option key={club} value={club}>{club}</option>)}
          </select>

          <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)} className="min-h-[44px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-sm font-bold text-white outline-none focus:border-[var(--accent)]/60 focus:border-[#29d39c]">
            <option value="ALL">All Positions</option>
            {roles.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>

          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-[44px] border border-[var(--border)] bg-[var(--secondary-surface)] px-3 text-sm font-bold text-white outline-none focus:border-[var(--accent)]/60 focus:border-[#29d39c]">
            <option value="ALL">All Statuses</option>
            <option value="UNSOLD">Unsold</option>
            <option value="ON_BLOCK">On Block</option>
            <option value="SOLD">Sold</option>
          </select>
        </div>

        {clubs.length > 0 && (
          <div className="mt-3 overflow-x-auto scrollbar-none">
            <div className="flex min-w-max gap-2">
              <button type="button" onClick={() => setClubFilter('ALL')} className={`min-h-[34px] border px-3 text-[11px] font-bold normal-case tracking-normal ${clubFilter === 'ALL' ? 'border-[var(--accent)] bg-[var(--accent)] text-[#06253c]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>All Clubs</button>
              {clubs.map((club) => (
                <button key={club} type="button" onClick={() => setClubFilter(club)} className={`min-h-[34px] border px-3 text-[11px] font-bold normal-case tracking-normal ${clubFilter === club ? 'border-[var(--accent)] bg-[var(--accent)] text-[#06253c]' : 'border-[var(--border)] text-[var(--text-secondary)]'}`}>
                  {club}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {filteredPlayers.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredPlayers.map((player) => (
            <article key={player.id} className="border border-[var(--border)] bg-[var(--main-surface)] p-4 transition hover:border-[var(--accent)]/40 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-white av-card-title">{player.name}</h3>
                  <div className="mt-1 flex items-center gap-2 text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">
                    <span>{player.realTeam}</span><span>•</span><span>{player.role}</span>
                  </div>
                </div>
                <span className="border border-[var(--border)] px-2 py-1 text-[11px] font-bold normal-case tracking-normal text-[var(--accent)]">{player.status}</span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <MiniStat label="Base price" value={`${player.basePrice.toFixed(1)} CR`} />
                <MiniStat label="Fantasy pts" value={String(player.fantasyPoints)} />
              </div>

              {player.status === 'UNSOLD' && (
                <button
                  onClick={() => { onNominatePlayer(player.id); setCurrentTab('auction'); }}
                  className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-4 text-[11px] normal-case tracking-normal transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa]"
                >
                  <Gavel className="h-4 w-4" /> Nominate Player
                </button>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="border border-[var(--border)] bg-[var(--main-surface)] p-8 text-center shadow-[0_18px_35px_rgba(0,0,0,.22)]">
          <div className="text-sm font-bold text-white">No players match these filters.</div>
          <p className="mt-1 text-[var(--text-muted)] text-[13px] leading-6">Choose another club or clear the filters.</p>
        </div>
      )}
    </div>
  );
};

const MiniStat = ({ label, value }: { label: string; value: string }) => (
  <div className="border border-[var(--border)] bg-[var(--secondary-surface)] p-3">
    <div className="text-[11px] font-bold normal-case tracking-normal text-[var(--text-muted)]">{label}</div>
    <div className="mt-1 text-sm font-bold text-white">{value}</div>
  </div>
);
