import React, { useState } from 'react';
import { Search, Filter, Plus, Users, Shield, Check, Gavel } from 'lucide-react';
import { Player } from '../types';

interface PlayerCatalogProps {
  players: Player[];
  onNominatePlayer: (playerId: string) => void;
  setCurrentTab: (tab: string) => void;
}

export const PlayerCatalog: React.FC<PlayerCatalogProps> = ({
  players,
  onNominatePlayer,
  setCurrentTab,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredPlayers = players.filter((p) => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.realTeam.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'ALL' || p.role === roleFilter;
    const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const roles = Array.from(new Set(players.map((p) => p.role)));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h2 className="text-xl font-extrabold text-slate-100">Master Player Pool</h2>
          <p className="text-xs text-slate-400">Search, filter, and nominate players for live bidding</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
            {filteredPlayers.length} / {players.length} Players
          </span>
        </div>
      </div>

      {/* Filter Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-900 p-4 rounded-xl border border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search by name or team..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-slate-950 text-slate-200 text-xs font-semibold pl-9 pr-3 py-2.5 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="bg-slate-950 text-slate-200 text-xs font-semibold px-3 py-2.5 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
        >
          <option value="ALL">All Roles</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-950 text-slate-200 text-xs font-semibold px-3 py-2.5 rounded-lg border border-slate-800 focus:outline-none focus:ring-1 focus:ring-amber-500"
        >
          <option value="ALL">All Statuses</option>
          <option value="UNSOLD">Unsold Only</option>
          <option value="ON_BLOCK">On Auction Block</option>
          <option value="SOLD">Sold</option>
        </select>
      </div>

      {/* Player Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPlayers.map((player) => (
          <div
            key={player.id}
            className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 hover:border-slate-700 transition-all"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-amber-400 font-bold text-sm">
                  {player.name.split(' ').map((n) => n[0]).join('')}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">{player.name}</h3>
                  <p className="text-xs text-slate-400">{player.realTeam}</p>
                </div>
              </div>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  player.status === 'SOLD'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : player.status === 'ON_BLOCK'
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {player.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-slate-950 p-2.5 rounded-lg text-center text-xs">
              <div>
                <span className="text-[10px] text-slate-500 block">Role</span>
                <span className="font-semibold text-slate-300">{player.role}</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Base Price</span>
                <span className="font-bold text-amber-400">${player.basePrice.toFixed(1)}M</span>
              </div>
              <div>
                <span className="text-[10px] text-slate-500 block">Fantasy Pts</span>
                <span className="font-bold text-emerald-400">{player.fantasyPoints}</span>
              </div>
            </div>

            {player.status === 'UNSOLD' && (
              <button
                onClick={() => {
                  onNominatePlayer(player.id);
                  setCurrentTab('auction');
                }}
                className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-lg text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Gavel className="w-3.5 h-3.5" />
                <span>Nominate for Auction</span>
              </button>
            )}

            {player.status === 'SOLD' && (
              <div className="text-xs text-slate-400 text-center py-1 bg-slate-950 rounded-lg">
                Sold for <span className="text-emerald-400 font-bold">${player.soldAmount?.toFixed(1)}M</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
