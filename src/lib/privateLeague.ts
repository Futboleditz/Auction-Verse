import { supabase } from './supabase';
import type { DbLeague, DbTeam } from './db';

export interface PrivateLeagueLookup {
  league: DbLeague;
  joined_teams_count: number;
  existing_team: DbTeam | null;
}

export async function lookupPrivateLeagueByInviteCode(inviteCode: string): Promise<PrivateLeagueLookup | null> {
  const code = inviteCode.trim().toUpperCase();
  if (!code) return null;

  const { data, error } = await supabase.rpc('lookup_private_league_by_invite_code', {
    p_invite_code: code,
  });

  if (error) {
    console.warn('[lookupPrivateLeagueByInviteCode] lookup failed:', error.message);
    throw error;
  }

  if (!data || !data.league) return null;
  return {
    league: data.league as DbLeague,
    joined_teams_count: Number(data.joined_teams_count || 0),
    existing_team: (data.existing_team || null) as DbTeam | null,
  };
}

export async function joinPrivateLeagueByInviteCode(params: {
  inviteCode: string;
  teamName: string;
  teamLogoUrl?: string | null;
}): Promise<DbTeam> {
  const { data, error } = await supabase.rpc('join_private_league', {
    p_invite_code: params.inviteCode.trim().toUpperCase(),
    p_team_name: params.teamName.trim(),
    p_team_logo_url: params.teamLogoUrl || null,
  });

  if (error) {
    console.warn('[joinPrivateLeagueByInviteCode] join failed:', error.message);
    throw error;
  }
  if (!data) throw new Error('Team creation returned no data.');
  return data as DbTeam;
}
