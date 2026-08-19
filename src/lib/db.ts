import { supabase } from './supabase';
import { isValidUUID } from './utils';

export interface DbLeague {
  id: string;
  commissioner_id: string;
  name: string;
  sport: 'FOOTBALL' | 'CRICKET' | 'BGMI' | 'FREE_FIRE';
  invite_code: string;
  status: 'UPCOMING' | 'LIVE_AUCTION' | 'SEASON_ACTIVE' | 'COMPLETED';
  mode: 'AUCTION' | 'DRAFT';
  auction_mode: 'LIVE' | 'MANUAL';
  total_budget_per_team: number;
  base_player_price: number;
  min_bid_increment: number;
  max_squad_size: number;
  max_teams: number;
  reauction_enabled: boolean;
  scoring_roster_type: 'TOP_11' | 'ALL_PLAYERS';
  football_scoring_ruleset: 'CLASSIC_FPL' | 'AUCTIONROOM_CUSTOM';
  trades_enabled?: boolean;
  esports_active_count: number;
  default_waiver_budget: number;
  weekly_waiver_limit: number;
  waiver_lock_hours: number;
  football_competition_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbTeam {
  id: string;
  league_id: string;
  manager_id: string;
  team_name: string;
  team_logo_url: string | null;
  budget: number;
  remaining_budget: number;
  remaining_waiver_budget: number;
  players_count: number;
  all_slots_filled: boolean;
  leadership_completed: boolean;
  is_ready?: boolean;
  created_at: string;
  updated_at: string;
}

export interface DbMasterPlayer {
  id: string;
  name: string;
  sport: 'FOOTBALL' | 'CRICKET' | 'BGMI' | 'FREE_FIRE';
  role: string;
  real_team: string;
  country_or_city: string | null;
  base_price: number;
  availability: 'ACTIVE' | 'INJURED' | 'SUSPENDED' | 'TRANSFERRED';
  created_at: string;
}

export interface DbSquadMember {
  id: string;
  league_id: string;
  team_id: string;
  player_id: string;
  acquired_price: number;
  leadership_role: 'NONE' | 'CAPTAIN' | 'VICE_CAPTAIN' | 'IGL';
  multiplier: number;
  is_active_lineup?: boolean;
  acquired_at: string;
}

export interface DbAuctionSession {
  id: string;
  league_id: string;
  current_player_id: string | null;
  current_bid: number;
  highest_bidder_team_id: string | null;
  timer_seconds: number;
  timer_expires_at: string | null;
  is_paused: boolean;
  player_status: 'UNSOLD' | 'ON_BLOCK' | 'SOLD';
  updated_at: string;
}

export interface DbAuctionBid {
  id: string;
  league_id: string;
  player_id: string;
  team_id: string;
  bid_amount: number;
  bid_timestamp: string;
}

// ------------------------------------------------------------------
// DATABASE QUERY FUNCTIONS
// ------------------------------------------------------------------

/**
 * Fetch all available football competitions from Supabase
 */
export async function fetchFootballCompetitionsFromDb(): Promise<{ id: string; name: string; is_launch_available: boolean }[]> {
  const { data, error } = await supabase
    .from('football_competitions')
    .select('id, name, is_launch_available');

  if (error) {
    console.warn('Supabase fetch football_competitions error:', error.message);
    return [];
  }
  return data || [];
}

export async function fetchLeaguesFromDb(): Promise<(DbLeague & { joined_teams_count?: number })[]> {
  try {
    const { data: leaguesData, error } = await supabase
      .from('leagues')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Supabase fetch leagues warning:', error.message);
      return [];
    }

    if (!leaguesData || leaguesData.length === 0) {
      return [];
    }

    // Get team counts for each league
    const { data: teamsData } = await supabase
      .from('teams')
      .select('league_id');

    const countsMap: Record<string, number> = {};
    if (teamsData) {
      teamsData.forEach((t) => {
        countsMap[t.league_id] = (countsMap[t.league_id] || 0) + 1;
      });
    }

    return leaguesData.map((dl) => ({
      ...dl,
      joined_teams_count: countsMap[dl.id] || 0,
    }));
  } catch (err) {
    console.error('Failed to fetch leagues:', err);
    return [];
  }
}

/**
 * Fetch a single league by its 6-character invite code
 */
export async function fetchLeagueByInviteCodeFromDb(inviteCode: string): Promise<DbLeague | null> {
  const code = inviteCode.trim().toUpperCase();
  if (!code) return null;

  const { data, error } = await supabase
    .from('leagues')
    .select('*')
    .ilike('invite_code', code)
    .single();

  if (error) {
    if (error.code !== 'PGRST116') {
      console.warn('Supabase fetch league by invite code error:', error.message);
    }
    return null;
  }

  return data;
}

/**
 * Fetch team owned by a specific manager in a league
 */
export async function fetchUserTeamInLeagueFromDb(leagueId: string, userId: string): Promise<DbTeam | null> {
  if (!leagueId || !userId || !isValidUUID(leagueId)) return null;

  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .eq('league_id', leagueId)
    .eq('manager_id', userId)
    .maybeSingle();

  if (error) {
    console.warn('Supabase fetch user team error:', error.message);
    return null;
  }

  return data;
}

/**
 * Create a new team in public.teams for an authenticated manager joining a league
 */
export async function createTeamInDb(teamInput: {
  league_id: string;
  team_name: string;
  team_logo_url?: string | null;
}): Promise<DbTeam> {
  // 1. Get authenticated user
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    console.error('Team creation blocked: No authenticated user found.', authError);
    throw new Error('You must be logged in to create a team.');
  }

  // 2. Fetch league to verify budget & capacity
  const league = await fetchLeagueByIdFromDb(teamInput.league_id);
  if (!league) {
    throw new Error('League not found.');
  }

  if (league.status === 'COMPLETED') {
    throw new Error('Cannot join a league that has already completed.');
  }

  // 3. Fetch existing teams in this league to check capacity and unique team name
  const existingTeams = await fetchTeamsFromDb(teamInput.league_id);

  if (existingTeams.length >= league.max_teams) {
    throw new Error(`This league has reached its maximum capacity of ${league.max_teams} teams.`);
  }

  // 4. Check if user already has a team in this league
  const userExistingTeam = existingTeams.find((t) => t.manager_id === user.id);
  if (userExistingTeam) {
    throw new Error(`You already have a team ("${userExistingTeam.team_name}") in this league.`);
  }

  // 5. Check if team name is duplicate in this league
  const nameExists = existingTeams.some(
    (t) => t.team_name.trim().toLowerCase() === teamInput.team_name.trim().toLowerCase()
  );
  if (nameExists) {
    throw new Error('A team with this name already exists in this league. Please choose a unique name.');
  }

  // 6. Build insert payload
  const insertPayload = {
    league_id: teamInput.league_id,
    manager_id: user.id,
    team_name: teamInput.team_name.trim(),
    team_logo_url: teamInput.team_logo_url || null,
    budget: Number(league.total_budget_per_team) || 100,
    remaining_budget: Number(league.total_budget_per_team) || 100,
    remaining_waiver_budget: Number(league.default_waiver_budget) || 100,
    players_count: 0,
    all_slots_filled: false,
    leadership_completed: false,
  };

  console.log('[createTeamInDb] Inserting team into public.teams for manager:', user.id);

  const { data, error } = await supabase
    .from('teams')
    .insert([insertPayload])
    .select()
    .single();

  if (error) {
    console.error('Error inserting team into Supabase public.teams:', error);
    throw error;
  }

  if (!data || !data.manager_id || data.manager_id !== user.id) {
    throw new Error('Verification failed: manager_id was not saved correctly.');
  }

  console.log('[createTeamInDb] Verified team created with manager_id:', data.manager_id);
  return data as DbTeam;
}

export async function createLeagueInDb(leagueData: Partial<DbLeague>): Promise<DbLeague | null> {
  // 1. Get the currently authenticated user using Supabase Auth
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  // 2. Prevent league creation if user is not authenticated
  if (authError || !user) {
    console.error('League creation blocked: No authenticated user found.', authError);
    throw new Error('You must be logged in to create a league.');
  }

  // 3. Always include commissioner_id: user.id in the insert payload
  const insertPayload = {
    ...leagueData,
    status: 'UPCOMING',
    commissioner_id: user.id,
    football_competition_id: leagueData.football_competition_id || null,
  };

  console.log('[createLeagueInDb] Inserting league into public.leagues with commissioner_id:', user.id);

  const { data, error } = await supabase
    .from('leagues')
    .insert([insertPayload])
    .select()
    .single();

  if (error) {
    console.error('Error inserting league into Supabase public.leagues:', error);
    throw error;
  }

  // 4. Verify that commissioner_id was stored correctly
  if (!data || !data.commissioner_id || data.commissioner_id !== user.id) {
    console.error('Verification failed: commissioner_id was not stored correctly in public.leagues:', data);
    throw new Error('Database verification failed: commissioner_id was not saved correctly.');
  }

  console.log('[createLeagueInDb] Verified league created with commissioner_id:', data.commissioner_id);

  // 5. Automatically create exactly ONE team for the commissioner (creator) in this league
  try {
    const { data: existingTeam } = await supabase
      .from('teams')
      .select('id')
      .eq('league_id', data.id)
      .eq('manager_id', user.id)
      .maybeSingle();

    if (!existingTeam) {
      let managerName = user.email ? user.email.split('@')[0] : 'Commissioner';
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('username, full_name')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.username && !profile.username.startsWith('user_')) {
          managerName = profile.username;
        } else if (profile?.full_name) {
          managerName = profile.full_name;
        } else if (profile?.username) {
          managerName = profile.username;
        }
      } catch (pErr) {
        console.warn('Could not fetch user profile for commissioner team name:', pErr);
      }

      const teamName = `${managerName}'s Team`;

      const teamInsertPayload = {
        league_id: data.id,
        manager_id: user.id,
        team_name: teamName,
        budget: Number(data.total_budget_per_team) || 100,
        remaining_budget: Number(data.total_budget_per_team) || 100,
        remaining_waiver_budget: Number(data.default_waiver_budget) || 100,
        players_count: 0,
        all_slots_filled: false,
        leadership_completed: false,
      };

      console.log('[createLeagueInDb] Auto-creating commissioner team as Team #1:', teamName);
      const { data: createdTeam, error: teamInsertErr } = await supabase
        .from('teams')
        .insert([teamInsertPayload])
        .select()
        .single();

      if (teamInsertErr) {
        console.error('Failed to create commissioner team:', teamInsertErr);
      } else {
        console.log('[createLeagueInDb] Successfully created commissioner team #1:', createdTeam);
      }
    } else {
      console.log('[createLeagueInDb] Commissioner team already exists for this league, avoiding duplicate.');
    }
  } catch (tErr) {
    console.error('Error during commissioner team creation:', tErr);
  }

  return data as DbLeague;
}

export async function fetchTeamsFromDb(leagueId: string): Promise<DbTeam[]> {
  if (!isValidUUID(leagueId)) return [];
  const { data, error } = await supabase
    .from('teams')
    .select('*')
    .eq('league_id', leagueId);

  if (error) {
    console.warn('Supabase fetch teams warning:', error.message);
    return [];
  }
  return data || [];
}

export interface JoinedTeamWithManager extends DbTeam {
  manager_username?: string;
  manager_email?: string;
}

/**
 * Fetch teams joined in a league along with their manager profiles from Supabase
 */
export async function fetchTeamsWithManagersFromDb(leagueId: string): Promise<JoinedTeamWithManager[]> {
  const { data: teamsData, error: teamsErr } = await supabase
    .from('teams')
    .select('*')
    .eq('league_id', leagueId)
    .order('created_at', { ascending: true });

  if (teamsErr) {
    console.warn('Supabase fetch teams warning:', teamsErr.message);
    return [];
  }

  if (!teamsData || teamsData.length === 0) {
    return [];
  }

  const managerIds = Array.from(new Set(teamsData.map((t) => t.manager_id).filter(Boolean)));
  const profilesMap: Record<string, { username: string; email: string }> = {};

  if (managerIds.length > 0) {
    try {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, username, email, full_name')
        .in('id', managerIds);

      if (profilesData) {
        profilesData.forEach((p) => {
          profilesMap[p.id] = {
            username: p.username || p.full_name || `user_${p.id.slice(0, 6)}`,
            email: p.email || '',
          };
        });
      }
    } catch (e) {
      console.warn('Could not fetch profiles for managers:', e);
    }
  }

  return teamsData.map((t) => ({
    ...t,
    is_ready: Boolean(t.is_ready),
    manager_username: profilesMap[t.manager_id]?.username || (t.manager_id ? `@user_${t.manager_id.slice(0, 6)}` : '@guest_manager'),
    manager_email: profilesMap[t.manager_id]?.email || '',
  }));
}

/**
 * Update participant team readiness status
 * Enforces ownership: manager_id = auth.uid()
 */
export async function updateTeamReadinessInDb(
  teamId: string,
  leagueId: string,
  isReady: boolean
): Promise<DbTeam | null> {
  if (!teamId || !isValidUUID(leagueId)) return null;

  const { data: { user }, error: userErr } = await supabase.auth.getUser();
  if (userErr || !user) {
    throw new Error('You must be signed in to update readiness status.');
  }

  const { data, error } = await supabase
    .from('teams')
    .update({
      is_ready: isReady,
      updated_at: new Date().toISOString(),
    })
    .eq('id', teamId)
    .eq('manager_id', user.id)
    .eq('league_id', leagueId)
    .select();

  if (error) {
    console.error('[updateTeamReadinessInDb] Supabase update error:', error.message);
    throw new Error(`Failed to update readiness: ${error.message}`);
  }

  if (!data || data.length === 0) {
    throw new Error('Team not found or you are not authorized to update readiness for this team.');
  }

  return data[0] as DbTeam;
}

/**
 * Fetch a single league by ID from Supabase
 */
export async function fetchLeagueByIdFromDb(leagueId: string): Promise<DbLeague | null> {
  const { data, error } = await supabase
    .from('leagues')
    .select('*')
    .eq('id', leagueId)
    .single();

  if (error) {
    console.warn('Supabase fetch league by ID error:', error.message);
    return null;
  }
  return data;
}

/**
 * Update league status in Supabase (e.g. Start Auction -> LIVE_AUCTION)
 */
export async function updateLeagueStatusInDb(leagueId: string, status: DbLeague['status']): Promise<boolean> {
  if (!isValidUUID(leagueId)) return false;
  const { data, error } = await supabase
    .from('leagues')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', leagueId)
    .select();

  if (error) {
    console.error('Error updating league status in Supabase:', {
      message: error.message,
      details: error.details,
      hint: error.hint,
      code: error.code,
    });
    return false;
  }

  if (!data || data.length === 0) {
    console.warn('League status update affected 0 rows for leagueId:', leagueId);
    return false;
  }

  return true;
}

/**
 * Check if a valid player pool exists for the selected sport.
 */
export async function checkEligiblePlayerPoolFromDb(sport: string, competitionId?: string): Promise<number> {
  const normalizedSport = (sport || '').trim().replace(/\s+/g, '_').toUpperCase();
  
  // Cricket, BGMI, and Free Fire do not have player tables yet.
  if (['CRICKET', 'BGMI', 'FREE_FIRE'].includes(normalizedSport)) {
    console.warn(`[checkEligiblePlayerPoolFromDb] No dedicated player table for sport "${normalizedSport}".`);
    return 0;
  }

  if (normalizedSport.includes('FOOTBALL')) {
    let query = supabase
      .from('football_players')
      .select('id', { count: 'exact', head: true })
      .eq('in_current_squad', true);

    if (competitionId) {
        query = (supabase
            .from('football_players')
            .select('id, football_player_competitions!inner(competition_id)', { count: 'exact', head: true }) as any)
            .eq('football_player_competitions.competition_id', competitionId)
            .eq('in_current_squad', true);
    }
    // Correct Supabase syntax for inner join:
    // .select('..., football_player_competitions!inner(competition_id)')
    // .eq('football_player_competitions.competition_id', competitionId)
    
    // Let's retry with the correct Supabase syntax
    const { count, error } = await (competitionId 
        ? supabase
            .from('football_players')
            .select('id, football_player_competitions!inner(competition_id)', { count: 'exact', head: true })
            .eq('football_player_competitions.competition_id', competitionId)
            .eq('in_current_squad', true)
        : supabase
            .from('football_players')
            .select('id', { count: 'exact', head: true })
            .eq('in_current_squad', true));
    
    if (error) {
      console.error(`[checkEligiblePlayerPoolFromDb] Error counting football_players:`, error);
      return 0;
    }
    return count || 0;
  }

  return 0;
}

/**
 * Count total players in a specific competition
 */
export async function countTotalPlayersInCompetition(competitionId: string): Promise<number> {
  const { count, error } = await supabase
    .from('football_player_competitions')
    .select('player_id', { count: 'exact', head: true })
    .eq('competition_id', competitionId);

  if (error) {
    console.error('Error counting total players:', error);
    return 0;
  }
  return count || 0;
}

/**
 * Count remaining players in a league that are eligible for auction
 */
export async function countRemainingPlayersInLeague(leagueId: string, competitionId: string, auctionSessionId: string): Promise<{remaining: number, processed: number, error: string | null}> {
  console.log('[DEBUG] Querying auction_player_results for session:', auctionSessionId);

  const { data: processedResults, error: processedErr } = await supabase
    .from('auction_player_results')
    .select('player_id')
    .eq('auction_session_id', auctionSessionId)
    .eq('phase_number', 1);

  if (processedErr) {
    console.error('Error fetching processed players:', processedErr);
    return {remaining: 0, processed: 0, error: processedErr.message};
  }
  
  const processedCount = processedResults ? processedResults.length : 0;
  console.log('[DEBUG] Query Success: sessionId=', auctionSessionId, 'processedCount=', processedCount);

  // Get total eligible players
  const { count: total, error: totalErr } = await supabase
    .from('football_player_competitions')
    .select('player_id', { count: 'exact', head: true })
    .eq('competition_id', competitionId);

  if (totalErr) {
    console.error('Error counting total players:', totalErr);
    return {remaining: 0, processed: processedCount, error: totalErr.message};
  }

  const remaining = (total || 0) - processedCount;
  
  return {remaining, processed: processedCount, error: null};
}

/**
 * Commissioner Auction Setup & Session Initialization
 */
export async function initializeAuctionSessionInDb(
  leagueId: string,
  updatedSettings?: Partial<DbLeague>
): Promise<{ success: boolean; session?: DbAuctionSession; error?: string }> {
  if (!isValidUUID(leagueId)) return { success: false, error: 'Invalid league ID' };
  try {
    // 1. Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: 'Authentication required. Please log in.' };
    }

    // 2. Fetch league & verify commissioner security check
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league) {
      return { success: false, error: 'League not found in database.' };
    }

    if (league.commissioner_id !== user.id) {
      return { success: false, error: 'Security violation: Only the league commissioner can start the auction.' };
    }

    // 3. Save/Update League Settings if provided
    if (updatedSettings && Object.keys(updatedSettings).length > 0) {
      const updateSuccess = await updateLeagueSettingsInDb(leagueId, updatedSettings);
      if (!updateSuccess) {
        return { success: false, error: 'Failed to update league auction settings in database.' };
      }
    }

    // 4. Validate start requirements
    const teams = await fetchTeamsFromDb(leagueId);
    if (teams.length < 2) {
      return { success: false, error: 'At least 2 teams are required to start the auction.' };
    }

    for (const team of teams) {
      if (!team.manager_id) {
        return { success: false, error: `Team "${team.team_name}" is missing a valid manager.` };
      }
      if (!team.budget || team.budget <= 0) {
        return { success: false, error: `Team "${team.team_name}" has an invalid or zero budget.` };
      }
    }

    // Check duplicate teams or manager IDs
    const teamNames = teams.map((t) => t.team_name.trim().toLowerCase());
    const uniqueNames = new Set(teamNames);
    if (uniqueNames.size !== teamNames.length) {
      return { success: false, error: 'Duplicate team names found in this league.' };
    }

    // Verify player pool in master_players
    const playerCount = await checkEligiblePlayerPoolFromDb(league.sport);
    if (playerCount === 0) {
      return { success: false, error: 'No eligible players found for this sport.' };
    }

    // 5. Idempotent check for auction_sessions
    const existingSession = await fetchAuctionSessionFromDb(leagueId);
    let sessionData: DbAuctionSession | null = existingSession;

    if (!existingSession) {
      // Diagnostic logging
      const { data: { user } } = await supabase.auth.getUser();
      console.log('AUCTIONVERSE_AUCTION_DIAGNOSTIC', {
        authenticatedUserId: user?.id ?? null,
        leagueId,
        leagueCommissionerId: league?.commissioner_id ?? null,
        currentLeagueStatus: league?.status ?? null,
        insertPayload: {
          league_id: leagueId,
          current_player_id: null,
          current_bid: 0,
          highest_bidder_team_id: null,
          timer_seconds: 15,
          timer_expires_at: null,
          is_paused: false,
          player_status: 'UNSOLD'
        }
      });
      
      const nextPlayerId = await getNextAuctionPlayer(leagueId, league.sport, null);

      const initialTimerExpiresAt = nextPlayerId ? new Date(Date.now() + 15000).toISOString() : null;
      const initialStatus = nextPlayerId ? 'ON_BLOCK' : 'UNSOLD';
      const initialBid = nextPlayerId ? Number(league.base_player_price || 1) : 0;
      
      const payload = {
        league_id: leagueId,
        current_player_id: nextPlayerId,
        current_bid: initialBid,
        highest_bidder_team_id: null,
        timer_seconds: 15,
        timer_expires_at: initialTimerExpiresAt,
        is_paused: false,
        player_status: initialStatus,
        updated_at: new Date().toISOString(),
      };
      
      const { data: newSession, error: createSessionErr } = await supabase
        .from('auction_sessions')
        .insert([payload])
        .select()
        .single();

      console.log('AUCTIONVERSE_AUCTION_INSERT_RESULT', {
        success: !createSessionErr,
        sessionId: newSession?.id ?? null,
        errorMessage: createSessionErr?.message ?? null,
        errorDetails: createSessionErr?.details ?? null,
        errorHint: createSessionErr?.hint ?? null,
        errorCode: createSessionErr?.code ?? null
      });

      if (createSessionErr) {
        return { success: false, error: `Failed to create auction session: ${createSessionErr.message}` };
      }
      sessionData = newSession;
    }

    // 6. Update league status to LIVE_AUCTION
    const statusUpdated = await updateLeagueStatusInDb(leagueId, 'LIVE_AUCTION');
    console.log('After updateLeagueStatusInDb:', {
      success: statusUpdated,
      returnedLeagueStatus: statusUpdated ? 'LIVE_AUCTION' : 'FAILED',
    });

    // STEP 3: Post-status-update DB Check
    const { data: postCheckData } = await supabase
        .from('auction_sessions')
        .select('*')
        .eq('league_id', leagueId);
      
    console.log('AUCTION SESSION POST-STATUS-UPDATE CHECK', {
      found: postCheckData && postCheckData.length > 0,
      sessionId: postCheckData && postCheckData.length > 0 ? postCheckData[0].id : null,
      leagueId: leagueId,
    });

    if (!statusUpdated) {
      return { success: false, error: 'Failed to update league status to LIVE_AUCTION.' };
    }

    return { success: true, session: sessionData || undefined };
  } catch (err: any) {
    console.error('Error during auction session initialization:', err);
    return { success: false, error: err.message || 'An unexpected error occurred.' };
  }
}

/**
 * Update league settings in Supabase
 */
export async function updateLeagueSettingsInDb(leagueId: string, settings: Partial<DbLeague>): Promise<boolean> {
  if (!isValidUUID(leagueId)) return false;
  const { data, error } = await supabase
    .from('leagues')
    .update({ ...settings, updated_at: new Date().toISOString() })
    .eq('id', leagueId)
    .select();

  if (error) {
    console.error('Error updating league settings in Supabase:', {
      message: error.message,
      details: error.details,
      hint: error.hint,
      code: error.code,
    });
    return false;
  }

  if (!data || data.length === 0) {
    console.warn('League settings update affected 0 rows for leagueId:', leagueId);
    return false;
  }

  return true;
}

/**
 * Fetch username or profile for commissioner
 */
export async function fetchProfileByIdFromDb(userId: string): Promise<string | null> {
  if (!userId) return null;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('username, full_name')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    return data.username || data.full_name || null;
  } catch (e) {
    return null;
  }
}

export async function fetchMasterPlayersFromDb(sport?: string, competitionId?: string): Promise<DbMasterPlayer[]> {
  const normalizedSport = (sport || '').trim().replace(/\s+/g, '_').toUpperCase();

  // Cricket, BGMI, and Free Fire do not have player tables yet.
  if (['CRICKET', 'BGMI', 'FREE_FIRE'].includes(normalizedSport)) {
    console.warn(`[fetchMasterPlayersFromDb] No dedicated player table for sport "${normalizedSport}".`);
    return [];
  }

  if (normalizedSport.includes('FOOTBALL')) {
    let query = supabase
      .from('football_players')
      .select('id, name, position, team_id, football_player_competitions!inner(competition_id)');
      
    if (competitionId) {
        query = query.eq('football_player_competitions.competition_id', competitionId);
    } else {
        // If no competitionId, maybe we shouldn't join at all, but the prompt says to use it.
        // If it's missing, let's just return nothing if it's required for football?
        return []; 
    }
    
    query = query.eq('in_current_squad', true);
    
    const { data, error } = await (query as any);
    
    if (error || !data) return [];
    
    return data.map(p => ({
        id: p.id,
        name: p.name,
        sport: 'FOOTBALL',
        role: p.position || 'Unknown',
        real_team: p.team_id || 'N/A',
        country_or_city: null,
        base_price: 1.0,
        availability: 'ACTIVE',
        created_at: new Date().toISOString()
    })) as DbMasterPlayer[];
  }

  return [];
}

export async function fetchSquadMembersFromDb(teamId: string): Promise<DbSquadMember[]> {
  const { data, error } = await supabase
    .from('squad_members')
    .select('*')
    .eq('team_id', teamId);

  if (error) {
    console.warn('Supabase fetch squad members warning:', error.message);
    return [];
  }
  return data || [];
}

export async function recordAuctionPlayerResult(params: {
  leagueId: string;
  playerId: string;
  auctionSessionId: string;
  status: 'SOLD' | 'UNSOLD';
  winningTeamId?: string | null;
  soldPrice?: number | null;
}) {
  const { leagueId, playerId, auctionSessionId, status, winningTeamId, soldPrice } = params;

  const { data, error } = await supabase
    .from('auction_player_results')
    .insert({
      league_id: leagueId,
      player_id: playerId,
      auction_session_id: auctionSessionId,
      phase_number: 1, // Default phase
      status,
      winning_team_id: winningTeamId || null,
      sold_price: soldPrice || null,
    })
    .select()
    .single();

  if (error) {
    console.error('[AUCTION_RESULT] INSERT FAILED', error);
    throw error;
  }

  console.log('[AUCTION_RESULT] INSERT SUCCESS', data);
  return data;
}

export async function fetchAuctionSessionFromDb(leagueId: string): Promise<DbAuctionSession | null> {
  if (!isValidUUID(leagueId)) return null;
  const { data, error } = await supabase
    .from('auction_sessions')
    .select('*')
    .eq('league_id', leagueId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.warn('Supabase fetch auction session warning:', error.message);
  }
  return data || null;
}

export async function recordAuctionBidInDb(bidData: Omit<DbAuctionBid, 'id' | 'bid_timestamp'>): Promise<DbAuctionBid | null> {
  if (!isValidUUID(bidData.league_id)) return null;
  const { data, error } = await supabase
    .from('auction_bids')
    .insert([bidData])
    .select()
    .single();

  if (error) {
    console.error('Error recording auction bid in Supabase:', error);
    throw error;
  }

  // Also update auction_session state
  await supabase
    .from('auction_sessions')
    .update({
      current_bid: bidData.bid_amount,
      highest_bidder_team_id: bidData.team_id,
      timer_expires_at: new Date(Date.now() + 15000).toISOString(),
      updated_at: new Date().toISOString()
    })
    .eq('league_id', bidData.league_id);

  return data;
}

export async function fetchUserLeaguesFromDb(userId: string): Promise<(DbLeague & { joined_teams_count?: number; user_team_name?: string })[]> {
  if (!userId) return [];
  try {
    // 1. Get team records for user
    const { data: userTeams } = await supabase
      .from('teams')
      .select('league_id, team_name')
      .eq('manager_id', userId);

    const userLeagueIds = userTeams ? userTeams.map((t) => t.league_id) : [];
    const teamNameMap: Record<string, string> = {};
    if (userTeams) {
      userTeams.forEach((t) => {
        teamNameMap[t.league_id] = t.team_name;
      });
    }

    // 2. Query leagues where commissioner_id = userId OR id in userLeagueIds
    let query = supabase.from('leagues').select('*');
    if (userLeagueIds.length > 0) {
      query = query.or(`commissioner_id.eq.${userId},id.in.(${userLeagueIds.map((id) => `"${id}"`).join(',')})`);
    } else {
      query = query.eq('commissioner_id', userId);
    }

    const { data: leaguesData, error } = await query.order('created_at', { ascending: false });

    if (error || !leaguesData) {
      console.warn('Fetch user leagues warning:', error?.message);
      return [];
    }

    // 3. Count joined teams for each league
    const leagueIds = leaguesData.map((l) => l.id);
    let countsMap: Record<string, number> = {};
    if (leagueIds.length > 0) {
      const { data: allTeams } = await supabase
        .from('teams')
        .select('league_id')
        .in('league_id', leagueIds);

      if (allTeams) {
        allTeams.forEach((t) => {
          countsMap[t.league_id] = (countsMap[t.league_id] || 0) + 1;
        });
      }
    }

    return leaguesData.map((dl) => ({
      ...dl,
      joined_teams_count: countsMap[dl.id] || 0,
      user_team_name: teamNameMap[dl.id] || undefined,
    }));
  } catch (err) {
    console.error('Failed to fetch user leagues:', err);
    return [];
  }
}

export interface DetailedAuctionBid {
  id: string;
  league_id: string;
  player_id: string;
  team_id: string;
  bid_amount: number;
  bid_timestamp: string;
  player_name?: string;
  player_role?: string;
  team_name?: string;
}

export async function fetchRecentBidsForLeagueFromDb(leagueId: string, limit = 8): Promise<DetailedAuctionBid[]> {
  if (!isValidUUID(leagueId)) return [];
  try {
    const { data: bids, error } = await supabase
      .from('auction_bids')
      .select('*')
      .eq('league_id', leagueId)
      .order('bid_timestamp', { ascending: false })
      .limit(limit);

    if (error || !bids || bids.length === 0) return [];

    const playerIds = Array.from(new Set(bids.map((b) => b.player_id).filter(Boolean)));
    const teamIds = Array.from(new Set(bids.map((b) => b.team_id).filter(Boolean)));

    const playerMap: Record<string, { name: string; role: string }> = {};
    const teamMap: Record<string, string> = {};

    if (playerIds.length > 0) {
      // Need a way to fetch names for non-football sports without master_players
      // Temporarily use empty names for non-football until dedicated tables exist
    }

    if (teamIds.length > 0) {
      const { data: teams } = await supabase
        .from('teams')
        .select('id, team_name')
        .in('id', teamIds);
      if (teams) {
        teams.forEach((t) => {
          teamMap[t.id] = t.team_name;
        });
      }
    }

    return bids.map((b) => ({
      ...b,
      player_name: playerMap[b.player_id]?.name || 'Player',
      player_role: playerMap[b.player_id]?.role || '',
      team_name: teamMap[b.team_id] || 'Franchise',
    }));
  } catch (err) {
    console.warn('Error fetching recent bids:', err);
    return [];
  }
}

export interface DetailedSquadMember extends DbSquadMember {
  player_name?: string;
  player_role?: string;
  real_team?: string;
  base_price?: number;
}

export async function fetchSquadMembersWithDetailsFromDb(teamId: string): Promise<DetailedSquadMember[]> {
  if (!teamId) {
    console.log('[DEBUG] fetchSquadMembersWithDetailsFromDb called with empty teamId');
    return [];
  }
  console.log('[DEBUG] Starting fetchSquadMembersWithDetailsFromDb for teamId:', teamId);
  try {
    // 1. Fetch ALL squad members for the team
    const { data: squad, error: squadError } = await supabase
      .from('squad_members')
      .select('*')
      .eq('team_id', teamId);

    if (squadError) {
      console.error('[DEBUG] Error fetching squad members from squad_members:', squadError);
      return [];
    }
    console.log('[DEBUG] Raw squad members fetched:', squad);

    if (!squad || squad.length === 0) {
        console.log('[DEBUG] No squad members found in squad_members for teamId:', teamId);
        return [];
    }

    // 2. Fetch all unique players from football_players
    const playerIds = Array.from(new Set(squad.map(s => s.player_id)));
    console.log('[DEBUG] Searching for football player IDs:', playerIds);
    
    const { data: players, error: playersError } = await supabase
      .from('football_players')
      .select('id, name, position, team_id')
      .in('id', playerIds);
    
    if (playersError) {
      console.error('[DEBUG] Error fetching football players from football_players:', playersError);
      return [];
    }
    console.log('[DEBUG] Football players fetched successfully. Count:', players?.length);

    const playersMap = new Map(players?.map(p => [p.id, p]));

    // 3. Map everything
    const result = squad.map((s: any) => {
      const p = playersMap.get(s.player_id);
      if (!p) {
        console.log('[DEBUG] Player not found in football_players for ID:', s.player_id);
      }
      return {
        ...s,
        player_name: p?.name || 'Unknown Player',
        player_role: p?.position || 'Unknown Position',
        real_team: p?.team_id || 'Unknown Team',
      };
    });

    console.log('[DEBUG] Final squad member mapping complete. Result length:', result.length);
    console.log('[DEBUG] Final mapped squad data:', result);

    return result;
  } catch (err) {
    console.error('Fatal error in fetchSquadMembersWithDetailsFromDb:', err);
    return [];
  }
}

export async function fetchAvailableWaiverPlayersFromDb(leagueId: string, competitionId: string) {
  // 1. Get all acquired player IDs in the league
  const { data: acquired, error: acquiredErr } = await supabase
    .from('squad_members')
    .select('player_id')
    .eq('league_id', leagueId);

  if (acquiredErr) return [];
  const acquiredIds = acquired.map(s => s.player_id);

  // 2. Fetch all players in competition
  let query = supabase
    .from('football_players')
    .select('id, name, position, team_id, football_player_competitions!inner(competition_id)')
    .eq('football_player_competitions.competition_id', competitionId);

  if (acquiredIds.length > 0) {
      query = query.not('id', 'in', `(${acquiredIds.join(',')})`);
  }
  
  const { data, error } = await query;
  
  if (error) {
    console.error('Error fetching available waiver players:', error);
    return [];
  }
  return data || [];
}

/**
 * Subscribe to realtime updates for live auction sessions
 */
export function subscribeToLiveAuction(
  leagueId: string,
  onSessionUpdate: (session: DbAuctionSession) => void,
  onNewBid: (bid: DbAuctionBid) => void
) {
  if (!isValidUUID(leagueId)) return () => {};
  const channel = supabase
    .channel(`league-auction-${leagueId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'auction_sessions',
      },
      (payload) => {
        console.log('Realtime auction_session update received:', payload);
        if (payload.new && (payload.new as DbAuctionSession).league_id === leagueId) {
          onSessionUpdate(payload.new as DbAuctionSession);
        } else {
          console.warn('Realtime auction_session update ignored: league_id mismatch or missing payload.new');
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'auction_bids',
        filter: `league_id=eq.${leagueId}`,
      },
      (payload) => {
        if (payload.new) {
          onNewBid(payload.new as DbAuctionBid);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Fetch all player IDs already acquired in a league
 */
export async function fetchSoldPlayerIdsInLeagueFromDb(leagueId: string): Promise<string[]> {
  if (!isValidUUID(leagueId)) return [];
  const { data, error } = await supabase
    .from('squad_members')
    .select('player_id')
    .eq('league_id', leagueId);

  if (error || !data) return [];
  return data.map((d) => d.player_id);
}

/**
 * Place a bid in a live auction session with strict validations
 */
export async function placeAuctionBidInDb(params: {
  leagueId: string;
  sessionId: string;
  playerId: string;
  userTeam: DbTeam;
  userId: string;
  bidAmount: number;
  minIncrement: number;
  currentBid: number;
  maxSquadSize: number;
}): Promise<{ success: boolean; error?: string }> {
  if (!isValidUUID(params.leagueId)) return { success: false, error: 'Invalid league ID' };
  try {
    const { userTeam, userId, bidAmount, minIncrement, currentBid, maxSquadSize } = params;

    // 1. Verify user authentication
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id !== userId) {
      return { success: false, error: 'Authentication required. Please log in.' };
    }

    // 2. Verify team manager
    if (userTeam.manager_id !== user.id) {
      return { success: false, error: 'Security violation: You can only place bids for your own team.' };
    }

    // 3. Verify budget
    if (userTeam.remaining_budget < bidAmount) {
      return { success: false, error: `Insufficient budget. Remaining: ${userTeam.remaining_budget} CR, Bid: ${bidAmount} CR.` };
    }

    // 4. Verify squad space
    if (userTeam.players_count >= maxSquadSize) {
      return { success: false, error: `Maximum squad size limit (${maxSquadSize} players) reached.` };
    }

    // 5. Verify bid amount rules
    if (bidAmount <= currentBid) {
      return { success: false, error: `Bid must be higher than current bid (${currentBid} CR).` };
    }

    const minValidBid = currentBid > 0 ? currentBid + minIncrement : minIncrement;
    if (bidAmount < minValidBid && currentBid > 0) {
      return { success: false, error: `Bid must be at least ${minValidBid} CR (min increment: ${minIncrement} CR).` };
    }

    // 6. Verify session state
    const session = await fetchAuctionSessionFromDb(params.leagueId);
    if (!session) {
      return { success: false, error: 'Auction session not found.' };
    }

    if (session.is_paused) {
      return { success: false, error: 'Auction is currently paused by the commissioner.' };
    }

    if (session.current_player_id !== params.playerId) {
      return { success: false, error: 'The active player on the block has changed.' };
    }

    // 7. Insert Bid Record
    const { error: bidErr } = await supabase
      .from('auction_bids')
      .insert([
        {
          league_id: params.leagueId,
          auction_session_id: session.id,
          player_id: params.playerId,
          team_id: userTeam.id,
          bid_amount: bidAmount,
          bid_timestamp: new Date().toISOString(),
        },
      ]);

    if (bidErr) {
      console.error('Error inserting auction bid:', bidErr);
      return { success: false, error: `Failed to record bid: ${bidErr.message}` };
    }

    // 8. Update Session state with 15s timer extension
    const newExpiresAt = new Date(Date.now() + 15000).toISOString();
    const { data: updatedSession, error: sessionUpdateErr } = await supabase
      .from('auction_sessions')
      .update({
        current_bid: bidAmount,
        highest_bidder_team_id: userTeam.id,
        timer_expires_at: newExpiresAt,
        player_status: 'ON_BLOCK',
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id)
      .eq('current_player_id', params.playerId)
      .select();

    if (sessionUpdateErr) {
      console.error('Error updating session after bid:', sessionUpdateErr);
      return { success: false, error: 'Failed to update auction session state.' };
    }

    if (!updatedSession || updatedSession.length === 0) {
      console.error('No rows updated in auction_sessions. State mismatch or permission denied.');
      return { success: false, error: 'Bid was not applied due to session mismatch or permission error.' };
    }

    return { success: true };
  } catch (err: any) {
    console.error('Error in placeAuctionBidInDb:', err);
    return { success: false, error: err.message || 'Failed to place bid.' };
  }
}

/**
 * Put a new player on the block (Commissioner Action)
 */
export async function setAuctionPlayerOnBlockInDb(
  leagueId: string,
  playerId: string,
  basePrice: number,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isValidUUID(leagueId)) return { success: false, error: 'Invalid league ID' };
  try {
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can nominate players.' };
    }

    let session = await fetchAuctionSessionFromDb(leagueId);
    const expiresAt = new Date(Date.now() + 15000).toISOString();

    if (!session) {
      const { data: newSession, error: createErr } = await supabase
        .from('auction_sessions')
        .insert([
          {
            league_id: leagueId,
            current_player_id: playerId,
            current_bid: basePrice,
            highest_bidder_team_id: null,
            timer_seconds: 15,
            timer_expires_at: expiresAt,
            is_paused: false,
            player_status: 'ON_BLOCK',
            updated_at: new Date().toISOString(),
          },
        ])
        .select()
        .single();

      if (createErr) {
        return { success: false, error: createErr.message };
      }
    } else {
      const { error: updateErr } = await supabase
        .from('auction_sessions')
        .update({
          current_player_id: playerId,
          current_bid: basePrice,
          highest_bidder_team_id: null,
          timer_expires_at: expiresAt,
          is_paused: false,
          player_status: 'ON_BLOCK',
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id).eq('current_player_id', session.current_player_id).select();

      if (updateErr) {
        return { success: false, error: updateErr.message };
      }
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to put player on block.' };
  }
}

/**
 * Pause or Resume Live Auction (Commissioner Action)
 */
export async function updateAuctionPauseStateInDb(
  leagueId: string,
  isPaused: boolean,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  if (!isValidUUID(leagueId)) return { success: false, error: 'Invalid league ID' };
  try {
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can control auction pause state.' };
    }

    const session = await fetchAuctionSessionFromDb(leagueId);
    if (!session) return { success: false, error: 'No active auction session.' };

    const timerExpiresAt = isPaused
      ? null
      : new Date(Date.now() + 15000).toISOString();

    const { error } = await supabase
      .from('auction_sessions')
      .update({
        is_paused: isPaused,
        timer_expires_at: timerExpiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id).eq('current_player_id', session.current_player_id).select();

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update pause state.' };
  }
}

/**
 * Restart Auction Timer (Commissioner Action)
 */
export async function restartAuctionTimerInDb(
  leagueId: string,
  userId: string,
  seconds = 15
): Promise<{ success: boolean; error?: string }> {
  if (!isValidUUID(leagueId)) return { success: false, error: 'Invalid league ID' };
  try {
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can restart the timer.' };
    }

    const session = await fetchAuctionSessionFromDb(leagueId);
    if (!session) return { success: false, error: 'No active auction session.' };

    const expiresAt = new Date(Date.now() + seconds * 1000).toISOString();

    const { error } = await supabase
      .from('auction_sessions')
      .update({
        timer_expires_at: expiresAt,
        is_paused: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id).eq('current_player_id', session.current_player_id).select();

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to restart timer.' };
  }
}

export async function getNextAuctionPlayer(leagueId: string, sport: string, currentPlayerId: string | null) {
  if (!isValidUUID(leagueId)) return null;

  // Fetch league to get competitionId
  const league = await fetchLeagueByIdFromDb(leagueId);
  if (!league) throw new Error('League not found');

  const squadMembersRes = await supabase.from('squad_members').select('player_id').eq('league_id', leagueId);
  
  if (squadMembersRes.error) {
    console.error('[getNextAuctionPlayer] Error fetching squad_members:', squadMembersRes.error);
    throw new Error(`Failed to fetch squad_members: ${squadMembersRes.error.message}`);
  }
  
  // Also exclude players from auction_player_results
  const resultsRes = await supabase.from('auction_player_results').select('player_id').eq('league_id', leagueId);
  
  const soldIds = squadMembersRes.data ? squadMembersRes.data.map(s => s.player_id) : [];
  const processedIds = resultsRes.data ? resultsRes.data.map(r => r.player_id) : [];
  
  const excludeSet = new Set([...soldIds, ...processedIds]);
  if (currentPlayerId) excludeSet.add(currentPlayerId);
  const excludeIds = Array.from(excludeSet);

  let query: any;
  if (sport.toUpperCase().includes('FOOTBALL')) {
    query = supabase
      .from('football_players')
      .select('id, football_player_competitions!inner(competition_id)')
      .eq('in_current_squad', true)
      .eq('football_player_competitions.competition_id', league.football_competition_id);
  } else {
    console.warn('[getNextAuctionPlayer] No dedicated player table for sport:', sport);
    return null;
  }

  const { data: allActivePlayers, error: playersErr } = await query;

  if (playersErr) {
    console.error('[getNextAuctionPlayer] Error fetching players:', playersErr);
    throw new Error(`Failed to fetch players: ${playersErr.message}`);
  }

  if (!allActivePlayers || allActivePlayers.length === 0) {
    console.log('[getNextAuctionPlayer] No active players found for sport:', sport);
    return null;
  }

  const eligiblePlayers = allActivePlayers.filter(p => !excludeIds.includes(p.id));
  
  if (eligiblePlayers.length === 0) {
    console.log('[getNextAuctionPlayer] All players sold or excluded. Total active:', allActivePlayers.length, 'Excluded:', excludeIds.length);
    return null;
  }

  const nextPlayerId = eligiblePlayers[Math.floor(Math.random() * eligiblePlayers.length)].id;
  return nextPlayerId;
}

/**
 * Hammer Down / Finalize Player Sale (Commissioner Action)
 * Deducts budget, adds squad_members record, and marks session player_status as SOLD
 */
export async function finalizePlayerSaleInDb(params: {
  leagueId: string;
  userId: string;
  expectedPlayerId?: string;
  manualWinnerTeamId?: string;
  manualPrice?: number;
}): Promise<{ success: boolean; winningTeamName?: string; finalPrice?: number; error?: string }> {
  try {
    const { leagueId, userId, expectedPlayerId, manualWinnerTeamId, manualPrice } = params;

    // 1. Verify commissioner
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can finalize player sales.' };
    }

    // 2. Fetch Session & Current Player
    const session = await fetchAuctionSessionFromDb(leagueId);
    if (!session || !session.current_player_id) {
      return { success: false, error: 'No active player on the block to sell.' };
    }

    if (expectedPlayerId && session.current_player_id !== expectedPlayerId) {
      // Idempotent success for duplicate/stale requests
      return { success: true, winningTeamName: 'the winning team', finalPrice: session.current_bid };
    }

    // Idempotency check: prevent duplicate sales
    if (session.player_status === 'SOLD') {
      return { success: false, error: 'Player has already been sold.' };
    }

    const winningTeamId = manualWinnerTeamId || session.highest_bidder_team_id;
    if (!winningTeamId) {
      return { success: false, error: 'No bids placed on this player. Mark as UNSOLD instead.' };
    }

    const finalSalePrice = manualPrice !== undefined ? manualPrice : session.current_bid;

    // 3. Fetch Winning Team
    const { data: teamData, error: teamErr } = await supabase
      .from('teams')
      .select('*')
      .eq('id', winningTeamId)
      .single();

    if (teamErr || !teamData) {
      return { success: false, error: 'Winning team record not found.' };
    }

    // 4. Validate budget & squad space
    if (teamData.remaining_budget < finalSalePrice) {
      return {
        success: false,
        error: `Team "${teamData.team_name}" has insufficient budget (${teamData.remaining_budget} CR) for sale price of ${finalSalePrice} CR.`,
      };
    }

    if (teamData.players_count >= league.max_squad_size) {
      return {
        success: false,
        error: `Team "${teamData.team_name}" has already reached max squad capacity (${league.max_squad_size}).`,
      };
    }

    // Check duplicate in squad_members
    const { data: existingSquad } = await supabase
      .from('squad_members')
      .select('id')
      .eq('league_id', leagueId)
      .eq('player_id', session.current_player_id)
      .maybeSingle();

    let alreadyAssigned = !!existingSquad;

    if (!alreadyAssigned) {
      // 5. Insert Squad Member
      const { error: squadErr } = await supabase
        .from('squad_members')
        .insert([
          {
            league_id: leagueId,
            team_id: winningTeamId,
            player_id: session.current_player_id,
            acquired_price: finalSalePrice,
            leadership_role: 'NONE',
            acquired_at: new Date().toISOString(),
          },
        ]);

      if (squadErr) {
        console.error('Error inserting squad member:', squadErr);
        if (squadErr.code === '23505' || squadErr.message.includes('unique constraint') || squadErr.message.includes('duplicate key')) {
          alreadyAssigned = true;
        } else {
          return { success: false, error: `Failed to assign player: ${squadErr.message}` };
        }
      }
    }

    if (!alreadyAssigned) {
      // 6. Deduct Budget & Update Team Count
      const newBudget = Math.max(0, Number(teamData.remaining_budget) - finalSalePrice);
      const newCount = Number(teamData.players_count) + 1;

      const updatePayload = {
        remaining_budget: newBudget,
        players_count: newCount,
        updated_at: new Date().toISOString(),
      };

      const { error: updateTeamErr } = await supabase
        .from('teams')
        .update(updatePayload)
        .eq('id', winningTeamId);

      if (updateTeamErr) {
        console.error('Error updating team budget:', updateTeamErr);
      }
    }

    // 7. Auto-nominate next player
    const nextPlayerId = await getNextAuctionPlayer(leagueId, league.sport, session.current_player_id);

    let sessionUpdateResult;
    if (nextPlayerId) {
      sessionUpdateResult = await supabase
        .from('auction_sessions')
        .update({
          player_status: 'ON_BLOCK',
          current_player_id: nextPlayerId,
          current_bid: Number(league.base_player_price || 1),
          highest_bidder_team_id: null,
          timer_expires_at: new Date(Date.now() + 15000).toISOString(),
          is_paused: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id).eq('current_player_id', params.expectedPlayerId || session.current_player_id).select();
    } else {
      sessionUpdateResult = await supabase
        .from('auction_sessions')
        .update({
          player_status: 'COMPLETED',
          current_player_id: null,
          current_bid: 0,
          highest_bidder_team_id: null,
          timer_expires_at: null,
          is_paused: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id).eq('current_player_id', params.expectedPlayerId || session.current_player_id).select();
    }

    if (sessionUpdateResult.error) {
      return { success: false, error: `Failed to advance auction session: ${sessionUpdateResult.error.message}` };
    }
    
    if (!sessionUpdateResult.data || sessionUpdateResult.data.length === 0) {
      const checkSession = await fetchAuctionSessionFromDb(leagueId);
      if (checkSession && checkSession.current_player_id !== (params.expectedPlayerId || session.current_player_id)) {
        return { success: true, winningTeamName: teamData.team_name, finalPrice: finalSalePrice };
      }
      return { success: false, error: 'Failed to advance auction session (zero rows updated). Player state might have changed.' };
    }

    const updatedSession = sessionUpdateResult.data[0];
    if (updatedSession.current_player_id !== (nextPlayerId || null)) {
      return { success: false, error: 'Auction session advanced but to wrong player state.' };
    }

    return {
      success: true,
      winningTeamName: teamData.team_name,
      finalPrice: finalSalePrice,
    };
  } catch (err: any) {
    console.error('Error in finalizePlayerSaleInDb:', err);
    return { success: false, error: err.message || 'Failed to sell player.' };
  }
}

/**
 * Mark Current Player as UNSOLD (Commissioner Action)
 */
export async function markPlayerUnsoldInDb(
  leagueId: string,
  userId: string,
  expectedPlayerId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can mark players unsold.' };
    }

    const session = await fetchAuctionSessionFromDb(leagueId);
    if (!session || !session.current_player_id) {
      return { success: false, error: 'No player currently on the block.' };
    }
    
    if (expectedPlayerId && session.current_player_id !== expectedPlayerId) {
      return { success: false, error: 'Player on block changed. Duplicate request ignored.' };
    }

    const nextPlayerId = await getNextAuctionPlayer(leagueId, league.sport, session.current_player_id);
    let error;

    if (nextPlayerId) {
      const result = await supabase
        .from('auction_sessions')
        .update({
          player_status: 'ON_BLOCK',
          current_player_id: nextPlayerId,
          current_bid: Number(league.base_player_price || 1),
          highest_bidder_team_id: null,
          timer_expires_at: new Date(Date.now() + 15000).toISOString(),
          is_paused: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id).eq('current_player_id', expectedPlayerId || session.current_player_id).select();
      error = result.error;
    } else {
      const result = await supabase
        .from('auction_sessions')
        .update({
          player_status: 'COMPLETED',
          current_player_id: null,
          current_bid: 0,
          highest_bidder_team_id: null,
          timer_expires_at: null,
          is_paused: false,
          updated_at: new Date().toISOString(),
        })
        .eq('id', session.id).eq('current_player_id', expectedPlayerId || session.current_player_id).select();
      error = result.error;
    }

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to mark player unsold.' };
  }
}

/**
 * Complete the live auction session and set league status to SEASON_ACTIVE
 * Protected Commissioner Action with strict state validations
 */
export async function completeAuctionInDb(
  leagueId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // 1. Verify commissioner
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league || league.commissioner_id !== userId) {
      return { success: false, error: 'Only the league commissioner can complete the auction.' };
    }

    // 2. Fetch session and check active player validation
    const session = await fetchAuctionSessionFromDb(leagueId);
    if (!session) {
      return { success: false, error: 'No auction session found for this league.' };
    }

    // 3. Update League status to SEASON_ACTIVE
    console.log('[DEBUG] Updating league status to SEASON_ACTIVE for leagueId:', leagueId);
    const { error: leagueErr, data: leagueData } = await supabase
      .from('leagues')
      .update({
        status: 'SEASON_ACTIVE',
        updated_at: new Date().toISOString(),
      })
      .eq('id', leagueId)
      .select();

    if (leagueErr) {
      console.error('Error updating league status to SEASON_ACTIVE:', leagueErr);
      return { success: false, error: `Failed to update league status: ${leagueErr.message}` };
    }
    console.log('[DEBUG] League status updated, data:', leagueData);

    // 4. Update Auction Session to completed state
    console.log('[DEBUG] Updating auction session for sessionId:', session.id);
    const { error: sessionErr, data: sessionData } = await supabase
      .from('auction_sessions')
      .update({
        current_player_id: null,
        current_bid: 0,
        highest_bidder_team_id: null,
        timer_expires_at: null,
        is_paused: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id)
      .select();

    if (sessionErr) {
      console.error('Error updating auction session:', sessionErr);
      return { success: false, error: `Failed to update auction session: ${sessionErr.message}` };
    }
    console.log('[DEBUG] Auction session updated, data:', sessionData);

    return { success: true };
  } catch (err: any) {
    console.error('Error in completeAuctionInDb:', err);
    return { success: false, error: err.message || 'Failed to complete auction.' };
  }
}

export interface AuctionSummaryStats {
  totalSold: number;
  totalUnsold: number;
  totalCrSpent: number;
  highestPurchase: {
    playerName: string;
    teamName: string;
    price: number;
  } | null;
  teamWithMostPlayers: {
    teamName: string;
    count: number;
  } | null;
  transactions: {
    id: string;
    player_name: string;
    player_role: string;
    real_team: string;
    team_name: string;
    acquired_price: number;
    acquired_at: string;
  }[];
  teamsSummary: JoinedTeamWithManager[];
}

/**
 * Fetch complete auction summary statistics and transaction history
 */
export async function fetchAuctionSummaryDataFromDb(
  leagueId: string
): Promise<AuctionSummaryStats | null> {
  try {
    const league = await fetchLeagueByIdFromDb(leagueId);
    if (!league) return null;

    // 1. Fetch all teams in league
    const teams = await fetchTeamsWithManagersFromDb(leagueId);

    // 2. Fetch master players for sport to calculate unsold count
    const masterPlayers = await fetchMasterPlayersFromDb(league.sport);

    // 3. Fetch all squad members for league
    const { data: squadData, error: squadErr } = await supabase
      .from('squad_members')
      .select(`
        id,
        acquired_price,
        acquired_at,
        team_id,
        player_id,
        teams (
          team_name
        )
      `)
      .eq('league_id', leagueId)
      .order('acquired_at', { ascending: false });

    if (squadErr) {
      console.error('Error fetching squad_members for summary:', squadErr);
    }

    // Secondary fetch for player names
    const playerIds = (squadData || []).map((item) => item.player_id);
    const { data: footballPlayers } = await supabase
      .from('football_players')
      .select('id, name, position, team_id')
      .in('id', playerIds);

    const playerMap = new Map(footballPlayers?.map(p => [p.id, p]));

    const transactions = (squadData || []).map((item: any) => {
      const player = playerMap.get(item.player_id);
      return {
        id: item.id,
        player_name: player?.name || 'Unknown Player',
        player_role: player?.position || 'UNKNOWN',
        real_team: 'N/A', // Need to fetch team info too if needed
        team_name: item.teams?.team_name || 'Unassigned',
        acquired_price: Number(item.acquired_price || 0),
        acquired_at: item.acquired_at || new Date().toISOString(),
      };
    });

    const totalSold = transactions.length;
    const totalUnsold = Math.max(0, masterPlayers.length - totalSold);
    const totalCrSpent = transactions.reduce((sum, t) => sum + t.acquired_price, 0);

    // Find highest purchase
    let highestPurchase = null;
    if (transactions.length > 0) {
      const sortedByPrice = [...transactions].sort((a, b) => b.acquired_price - a.acquired_price);
      const top = sortedByPrice[0];
      highestPurchase = {
        playerName: top.player_name,
        teamName: top.team_name,
        price: top.acquired_price,
      };
    }

    // Find team with most players
    let teamWithMostPlayers = null;
    if (teams.length > 0) {
      const sortedByCount = [...teams].sort((a, b) => b.players_count - a.players_count);
      const topTeam = sortedByCount[0];
      if (topTeam.players_count > 0) {
        teamWithMostPlayers = {
          teamName: topTeam.team_name,
          count: topTeam.players_count,
        };
      }
    }

    return {
      totalSold,
      totalUnsold,
      totalCrSpent,
      highestPurchase,
      teamWithMostPlayers,
      transactions,
      teamsSummary: teams,
    };
  } catch (err) {
    console.error('Error in fetchAuctionSummaryDataFromDb:', err);
    return null;
  }
}

// ------------------------------------------------------------------
// FOOTBALL FANTASY SCORING DB FUNCTIONS
// ------------------------------------------------------------------

import {
  FootballMatch,
  FootballPlayerStat,
  FootballMatchStatsInput,
  calculateFootballBasePoints,
} from './footballScoring';

/**
 * Update Captain / Vice Captain leadership role for a squad member
 */
export async function updateSquadLeadershipRoleInDb(
  squadMemberId: string,
  teamId: string,
  role: 'NONE' | 'CAPTAIN' | 'VICE_CAPTAIN' | 'IGL',
  multiplier: number
): Promise<{ success: boolean; error?: string }> {
  try {
    // If setting CAPTAIN or VICE_CAPTAIN or IGL, reset any existing player on this team with the same role
    if (role === 'CAPTAIN' || role === 'VICE_CAPTAIN' || role === 'IGL') {
      const { data: existingSquad } = await supabase
        .from('squad_members')
        .select('id, leadership_role')
        .eq('team_id', teamId);

      if (existingSquad) {
        for (const m of existingSquad) {
          if (m.leadership_role === role && m.id !== squadMemberId) {
            await supabase
              .from('squad_members')
              .update({ leadership_role: 'NONE', multiplier: 1 })
              .eq('id', m.id);
          }
        }
      }
    }

    const { error } = await supabase
      .from('squad_members')
      .update({
        leadership_role: role,
        multiplier: multiplier,
      })
      .eq('id', squadMemberId);

    if (error) {
      console.warn('Supabase update squad leadership warning:', error.message);
    }
    return { success: true };
  } catch (err: any) {
    console.error('Error updating squad leadership role:', err);
    return { success: false, error: err.message };
  }
}

export async function updateSquadActiveLineupInDb(
  squadMemberId: string,
  isActiveLineup: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('squad_members')
      .update({ is_active_lineup: isActiveLineup })
      .eq('id', squadMemberId);

    if (error) {
      console.warn('Supabase update active lineup warning:', error.message);
    }
    return { success: true };
  } catch (err: any) {
    console.error('Error updating active lineup:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch matches for a football league
 */
export async function fetchFootballMatchesFromDb(leagueId: string): Promise<FootballMatch[]> {
  try {
    const { data, error } = await supabase
      .from('football_matches')
      .select('*')
      .eq('league_id', leagueId)
      .order('gameweek', { ascending: true });

    if (error) {
      const local = localStorage.getItem(`football_matches_${leagueId}`);
      return local ? JSON.parse(local) : [];
    }
    return data || [];
  } catch (err) {
    const local = localStorage.getItem(`football_matches_${leagueId}`);
    return local ? JSON.parse(local) : [];
  }
}

/**
 * Create a new football match in a league (Commissioner action)
 */
export async function createFootballMatchInDb(
  leagueId: string,
  gameweek: number,
  opponent: string
): Promise<FootballMatch> {
  const newMatch: FootballMatch = {
    id: `match_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    league_id: leagueId,
    gameweek: gameweek,
    opponent: opponent || `Gameweek ${gameweek}`,
    match_date: new Date().toISOString(),
    is_finalized: false,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('football_matches')
      .insert([newMatch])
      .select()
      .single();

    if (!error && data) {
      return data;
    }
  } catch (e) {
    console.warn('Using local fallback for football_matches:', e);
  }

  const localMatches = await fetchFootballMatchesFromDb(leagueId);
  localMatches.push(newMatch);
  localStorage.setItem(`football_matches_${leagueId}`, JSON.stringify(localMatches));
  return newMatch;
}

/**
 * Fetch player performance stats across matches
 */
export async function fetchFootballPlayerStatsFromDb(
  leagueId: string,
  matchId?: string
): Promise<FootballPlayerStat[]> {
  try {
    let query = supabase.from('football_player_stats').select('*').eq('league_id', leagueId);
    if (matchId) {
      query = query.eq('match_id', matchId);
    }
    const { data, error } = await query;
    if (error) {
      const local = localStorage.getItem(`football_stats_${leagueId}`);
      const statsList: FootballPlayerStat[] = local ? JSON.parse(local) : [];
      return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
    }
    return data || [];
  } catch (err) {
    const local = localStorage.getItem(`football_stats_${leagueId}`);
    const statsList: FootballPlayerStat[] = local ? JSON.parse(local) : [];
    return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
  }
}

/**
 * Save player match statistics and calculate base points
 */
export async function saveFootballPlayerStatInDb(
  statPayload: Omit<FootballPlayerStat, 'id' | 'created_at'>
): Promise<{ success: boolean; error?: string }> {
  const newId = `stat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const record: FootballPlayerStat = {
    ...statPayload,
    id: newId,
    created_at: new Date().toISOString(),
  };

  try {
    const { error } = await supabase
      .from('football_player_stats')
      .upsert([record], { onConflict: 'match_id,player_id' });

    if (error) {
      console.warn('Supabase player stat save warning, storing locally:', error.message);
      const local = localStorage.getItem(`football_stats_${statPayload.league_id}`);
      let statsList: FootballPlayerStat[] = local ? JSON.parse(local) : [];
      const existingIdx = statsList.findIndex(
        (s) => s.match_id === statPayload.match_id && s.player_id === statPayload.player_id
      );
      if (existingIdx >= 0) {
        statsList[existingIdx] = { ...statsList[existingIdx], ...record };
      } else {
        statsList.push(record);
      }
      localStorage.setItem(`football_stats_${statPayload.league_id}`, JSON.stringify(statsList));
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Finalize a match (Commissioner Action)
 */
export async function finalizeFootballMatchInDb(
  matchId: string,
  leagueId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('football_matches')
      .update({ is_finalized: true })
      .eq('id', matchId);

    if (error) {
      console.warn('Finalize match Supabase warning, updating local storage:', error.message);
    }

    const matches = await fetchFootballMatchesFromDb(leagueId);
    const updated = matches.map((m) => (m.id === matchId ? { ...m, is_finalized: true } : m));
    localStorage.setItem(`football_matches_${leagueId}`, JSON.stringify(updated));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export interface FootballTeamStanding {
  team_id: string;
  team_name: string;
  manager_id: string;
  manager_username: string;
  total_fantasy_points: number;
  players_count: number;
  captain_name: string | null;
  vice_captain_name: string | null;
}

/**
 * Calculate football league fantasy standings with real match points and multipliers
 */
export async function fetchFootballStandingsFromDb(leagueId: string): Promise<FootballTeamStanding[]> {
  try {
    const teams = await fetchTeamsWithManagersFromDb(leagueId);

    const { data: squadData } = await supabase
      .from('squad_members')
      .select(`
        id,
        team_id,
        player_id,
        leadership_role,
        multiplier,
        master_players (
          name,
          role
        )
      `)
      .eq('league_id', leagueId);

    const allStats = await fetchFootballPlayerStatsFromDb(leagueId);

    const playerBasePointsMap: Record<string, number> = {};
    allStats.forEach((st) => {
      playerBasePointsMap[st.player_id] = (playerBasePointsMap[st.player_id] || 0) + (st.base_points || 0);
    });

    const standings: FootballTeamStanding[] = teams.map((team) => {
      const teamSquad = (squadData || []).filter((sm: any) => sm.team_id === team.id);

      let totalPoints = 0;
      let captainName: string | null = null;
      let viceCaptainName: string | null = null;

      teamSquad.forEach((sm: any) => {
        const pName = sm.master_players?.name || 'Player';
        const role = sm.leadership_role || 'NONE';
        const mult = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;

        if (role === 'CAPTAIN') captainName = pName;
        if (role === 'VICE_CAPTAIN') viceCaptainName = pName;

        const basePts = playerBasePointsMap[sm.player_id] || 0;
        totalPoints += basePts * mult;
      });

      return {
        team_id: team.id,
        team_name: team.team_name,
        manager_id: team.manager_id,
        manager_username: team.manager_username,
        total_fantasy_points: Math.round(totalPoints * 10) / 10,
        players_count: team.players_count,
        captain_name: captainName,
        vice_captain_name: viceCaptainName,
      };
    });

    standings.sort((a, b) => b.total_fantasy_points - a.total_fantasy_points);
    return standings;
  } catch (err) {
    console.error('Error calculating football standings:', err);
    return [];
  }
}

// ------------------------------------------------------------------
// CRICKET FANTASY SCORING DB FUNCTIONS
// ------------------------------------------------------------------

import {
  CricketMatch,
  CricketPlayerStat,
  CricketMatchStatsInput,
  CricketScoreBreakdown,
  calculateCricketScoreBreakdown,
} from './cricketScoring';

/**
 * Fetch matches for a Cricket league
 */
export async function fetchCricketMatchesFromDb(leagueId: string): Promise<CricketMatch[]> {
  try {
    const { data, error } = await supabase
      .from('cricket_matches')
      .select('*')
      .eq('league_id', leagueId)
      .order('gameweek', { ascending: true });

    if (error) {
      const local = localStorage.getItem(`cricket_matches_${leagueId}`);
      return local ? JSON.parse(local) : [];
    }
    return data || [];
  } catch (err) {
    const local = localStorage.getItem(`cricket_matches_${leagueId}`);
    return local ? JSON.parse(local) : [];
  }
}

/**
 * Create a new Cricket match in a league (Commissioner action)
 */
export async function createCricketMatchInDb(
  leagueId: string,
  gameweek: number,
  opponent: string
): Promise<CricketMatch> {
  const newMatch: CricketMatch = {
    id: `cricket_match_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    league_id: leagueId,
    gameweek: gameweek,
    opponent: opponent || `Match ${gameweek}`,
    match_date: new Date().toISOString(),
    is_finalized: false,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('cricket_matches')
      .insert([newMatch])
      .select()
      .single();

    if (!error && data) {
      return data;
    }
  } catch (e) {
    console.warn('Using local fallback for cricket_matches:', e);
  }

  const localMatches = await fetchCricketMatchesFromDb(leagueId);
  localMatches.push(newMatch);
  localStorage.setItem(`cricket_matches_${leagueId}`, JSON.stringify(localMatches));
  return newMatch;
}

/**
 * Fetch player performance stats across matches
 */
export async function fetchCricketPlayerStatsFromDb(
  leagueId: string,
  matchId?: string
): Promise<CricketPlayerStat[]> {
  try {
    let query = supabase.from('cricket_player_stats').select('*').eq('league_id', leagueId);
    if (matchId) {
      query = query.eq('match_id', matchId);
    }
    const { data, error } = await query;
    if (error) {
      const local = localStorage.getItem(`cricket_stats_${leagueId}`);
      const statsList: CricketPlayerStat[] = local ? JSON.parse(local) : [];
      return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
    }
    return data || [];
  } catch (err) {
    const local = localStorage.getItem(`cricket_stats_${leagueId}`);
    const statsList: CricketPlayerStat[] = local ? JSON.parse(local) : [];
    return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
  }
}

/**
 * Save Cricket player match statistics and breakdown
 */
export async function saveCricketPlayerStatInDb(
  statPayload: Omit<CricketPlayerStat, 'id' | 'created_at'>
): Promise<{ success: boolean; error?: string }> {
  const newId = `cricket_stat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const record: CricketPlayerStat = {
    ...statPayload,
    id: newId,
    created_at: new Date().toISOString(),
  };

  try {
    const { error } = await supabase
      .from('cricket_player_stats')
      .upsert([record], { onConflict: 'match_id,player_id' });

    if (error) {
      console.warn('Supabase Cricket player stat save warning, storing locally:', error.message);
      const local = localStorage.getItem(`cricket_stats_${statPayload.league_id}`);
      let statsList: CricketPlayerStat[] = local ? JSON.parse(local) : [];
      const existingIdx = statsList.findIndex(
        (s) => s.match_id === statPayload.match_id && s.player_id === statPayload.player_id
      );
      if (existingIdx >= 0) {
        statsList[existingIdx] = { ...statsList[existingIdx], ...record };
      } else {
        statsList.push(record);
      }
      localStorage.setItem(`cricket_stats_${statPayload.league_id}`, JSON.stringify(statsList));
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Finalize a Cricket match (Commissioner Action)
 */
export async function finalizeCricketMatchInDb(
  matchId: string,
  leagueId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('cricket_matches')
      .update({ is_finalized: true })
      .eq('id', matchId);

    if (error) {
      console.warn('Finalize Cricket match Supabase warning, updating local storage:', error.message);
    }

    const matches = await fetchCricketMatchesFromDb(leagueId);
    const updated = matches.map((m) => (m.id === matchId ? { ...m, is_finalized: true } : m));
    localStorage.setItem(`cricket_matches_${leagueId}`, JSON.stringify(updated));

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export interface CricketTeamStanding {
  team_id: string;
  team_name: string;
  manager_id: string;
  manager_username: string;
  total_fantasy_points: number;
  players_count: number;
  captain_name: string | null;
  vice_captain_name: string | null;
}

/**
 * Calculate Cricket league fantasy standings with real match points and multipliers
 */
export async function fetchCricketStandingsFromDb(leagueId: string): Promise<CricketTeamStanding[]> {
  try {
    const teams = await fetchTeamsWithManagersFromDb(leagueId);

    const { data: squadData } = await supabase
      .from('squad_members')
      .select(`
        id,
        team_id,
        player_id,
        leadership_role,
        multiplier,
        master_players (
          name,
          role
        )
      `)
      .eq('league_id', leagueId);

    const allStats = await fetchCricketPlayerStatsFromDb(leagueId);

    const playerTotalPointsMap: Record<string, number> = {};
    allStats.forEach((st) => {
      playerTotalPointsMap[st.player_id] = (playerTotalPointsMap[st.player_id] || 0) + (st.total_match_points || 0);
    });

    const standings: CricketTeamStanding[] = teams.map((team) => {
      const teamSquad = (squadData || []).filter((sm: any) => sm.team_id === team.id);

      let totalPoints = 0;
      let captainName: string | null = null;
      let viceCaptainName: string | null = null;

      teamSquad.forEach((sm: any) => {
        const pName = sm.master_players?.name || 'Player';
        const role = sm.leadership_role || 'NONE';
        const mult = role === 'CAPTAIN' ? 2 : role === 'VICE_CAPTAIN' ? 1.5 : 1;

        if (role === 'CAPTAIN') captainName = pName;
        if (role === 'VICE_CAPTAIN') viceCaptainName = pName;

        const basePts = playerTotalPointsMap[sm.player_id] || 0;
        totalPoints += basePts * mult;
      });

      return {
        team_id: team.id,
        team_name: team.team_name,
        manager_id: team.manager_id,
        manager_username: team.manager_username,
        total_fantasy_points: Math.round(totalPoints * 10) / 10,
        players_count: team.players_count,
        captain_name: captainName,
        vice_captain_name: viceCaptainName,
      };
    });

    standings.sort((a, b) => b.total_fantasy_points - a.total_fantasy_points);
    return standings;
  } catch (err) {
    console.error('Error calculating Cricket standings:', err);
    return [];
  }
}

export async function fetchUnsoldPlayersFromDb(leagueId: string) {
  const { data, error } = await supabase
    .from('master_players')
    .select('*')
    .eq('league_id', leagueId)
    .is('team_id', null);
  
  if (error) {
    console.error('Error fetching unsold players:', error);
    return [];
  }
  return data || [];
}

export async function fetchWaiverBidsFromDb(leagueId: string, teamId: string) {
  // 1. Fetch bids
  const { data: bids, error: bidsError } = await supabase
    .from('waiver_bids')
    .select('*')
    .eq('team_id', teamId)
    .order('created_at', { ascending: false });

  if (bidsError || !bids) return { data: [], error: bidsError };

  // 2. Resolve players
  const addIds = [...new Set(bids.map((b) => b.add_player_id))];
  const dropIds = [...new Set(bids.map((b) => b.drop_player_id).filter(Boolean))];

  // Fetch squad members to resolve old drop_player_id (squad_members.id)
  const { data: squads } = await supabase
    .from('squad_members')
    .select('id, player_id')
    .in('id', dropIds);

  const squadMap = new Map(squads?.map((s) => [s.id, s.player_id]));

  // Get all player IDs that need resolving (adds + resolved drops)
  const resolvedDropIds = dropIds.map(id => squadMap.get(id) || id);
  const allPlayerIds = [...new Set([...addIds, ...resolvedDropIds])];

  const { data: players } = await supabase
    .from('football_players')
    .select('id, name')
    .in('id', allPlayerIds);

  const playerMap = new Map(players?.map((p) => [p.id, p.name]));

  // 3. Map bids
  const data = bids.map((b) => ({
    ...b,
    football_players_add: { name: playerMap.get(b.add_player_id) },
    football_players_drop: { name: playerMap.get(resolvedDropIds.find((_, i) => dropIds[i] === b.drop_player_id) || '') },
  }));

  return { data, error: null };
}

export async function submitWaiverBidToDb(
  leagueId: string,
  teamId: string,
  addPlayerId: string,
  dropPlayerId: string | null,
  bidAmount: number
) {
  return await supabase
    .from('waiver_bids')
    .insert({
      league_id: leagueId,
      team_id: teamId,
      add_player_id: addPlayerId,
      drop_player_id: dropPlayerId,
      bid_amount: bidAmount,
      status: 'PENDING',
    });
}

import {
  BgmiMatch,
  BgmiPlayerStat,
  BgmiMatchStatsInput,
  calculateBgmiScoreBreakdown,
} from './bgmiScoring';

import {
  FreeFireMatch,
  FreeFirePlayerStat,
  FreeFireMatchStatsInput,
  calculateFreeFireScoreBreakdown,
} from './freeFireScoring';

export async function fetchBgmiMatchesFromDb(leagueId: string): Promise<BgmiMatch[]> {
  try {
    const { data, error } = await supabase
      .from('bgmi_matches')
      .select('*')
      .eq('league_id', leagueId)
      .order('match_number', { ascending: true });

    if (error) {
      console.warn('Supabase fetch BGMI matches warning, using local storage:', error.message);
      const local = localStorage.getItem(`bgmi_matches_${leagueId}`);
      return local ? JSON.parse(local) : [];
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching BGMI matches:', err);
    const local = localStorage.getItem(`bgmi_matches_${leagueId}`);
    return local ? JSON.parse(local) : [];
  }
}

export async function createBgmiMatchInDb(
  leagueId: string,
  matchNumber: number,
  mapName: string
): Promise<BgmiMatch> {
  const newMatch: BgmiMatch = {
    id: 'bgmi_match_' + Date.now(),
    league_id: leagueId,
    match_number: matchNumber,
    map_name: mapName,
    match_date: new Date().toISOString(),
    is_finalized: false,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('bgmi_matches')
      .insert({
        league_id: leagueId,
        match_number: matchNumber,
        map_name: mapName,
      })
      .select()
      .single();

    if (error) {
      console.warn('Supabase create BGMI match warning, using local storage fallback:', error.message);
      const localMatches = await fetchBgmiMatchesFromDb(leagueId);
      localMatches.push(newMatch);
      localStorage.setItem(`bgmi_matches_${leagueId}`, JSON.stringify(localMatches));
      return newMatch;
    }
    return data;
  } catch (err) {
    console.error('Error creating BGMI match:', err);
    const localMatches = await fetchBgmiMatchesFromDb(leagueId);
    localMatches.push(newMatch);
    localStorage.setItem(`bgmi_matches_${leagueId}`, JSON.stringify(localMatches));
    return newMatch;
  }
}

export async function fetchBgmiPlayerStatsFromDb(
  leagueId: string,
  matchId?: string
): Promise<BgmiPlayerStat[]> {
  try {
    let query = supabase.from('bgmi_player_stats').select('*').eq('league_id', leagueId);
    if (matchId) {
      query = query.eq('match_id', matchId);
    }
    const { data, error } = await query;
    if (error) {
      console.warn('Supabase fetch BGMI player stats warning:', error.message);
      const local = localStorage.getItem(`bgmi_stats_${leagueId}`);
      const statsList: BgmiPlayerStat[] = local ? JSON.parse(local) : [];
      return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching BGMI player stats:', err);
    const local = localStorage.getItem(`bgmi_stats_${leagueId}`);
    const statsList: BgmiPlayerStat[] = local ? JSON.parse(local) : [];
    return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
  }
}

export async function saveBgmiPlayerStatInDb(
  statPayload: Omit<BgmiPlayerStat, 'id' | 'created_at'>
): Promise<{ success: boolean; data?: BgmiPlayerStat; error?: string }> {
  const record: BgmiPlayerStat = {
    ...statPayload,
    id: 'bgmi_stat_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('bgmi_player_stats')
      .upsert(statPayload, { onConflict: 'match_id,player_id' })
      .select()
      .single();

    if (error) {
      console.warn('Supabase BGMI player stat save warning, storing locally:', error.message);
      const local = localStorage.getItem(`bgmi_stats_${statPayload.league_id}`);
      let statsList: BgmiPlayerStat[] = local ? JSON.parse(local) : [];
      statsList = statsList.filter(
        (s) => !(s.match_id === statPayload.match_id && s.player_id === statPayload.player_id)
      );
      statsList.push(record);
      localStorage.setItem(`bgmi_stats_${statPayload.league_id}`, JSON.stringify(statsList));
      return { success: true, data: record };
    }
    return { success: true, data };
  } catch (err: any) {
    console.error('Error saving BGMI player stat:', err);
    return { success: false, error: err.message };
  }
}

export async function finalizeBgmiMatchInDb(
  matchId: string,
  leagueId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('bgmi_matches')
      .update({ is_finalized: true })
      .eq('id', matchId);

    if (error) {
      console.warn('Finalize BGMI match Supabase warning, updating local storage:', error.message);
    }
    const matches = await fetchBgmiMatchesFromDb(leagueId);
    const updated = matches.map((m) => (m.id === matchId ? { ...m, is_finalized: true } : m));
    localStorage.setItem(`bgmi_matches_${leagueId}`, JSON.stringify(updated));

    return { success: true };
  } catch (err: any) {
    console.error('Error finalizing BGMI match:', err);
    return { success: false, error: err.message };
  }
}

export interface BgmiTeamStanding {
  team_id: string;
  team_name: string;
  manager_id: string;
  manager_username: string;
  total_fantasy_points: number;
  players_count: number;
  igl_name: string | null;
}

export async function fetchBgmiStandingsFromDb(leagueId: string): Promise<BgmiTeamStanding[]> {
  try {
    const teams = await fetchTeamsWithManagersFromDb(leagueId);

    const { data: squadData } = await supabase
      .from('squad_members')
      .select(`
        id,
        team_id,
        player_id,
        leadership_role,
        multiplier,
        is_active_lineup,
        master_players (
          name,
          role
        )
      `)
      .eq('league_id', leagueId);

    const allStats = await fetchBgmiPlayerStatsFromDb(leagueId);

    const playerTotalPointsMap: Record<string, number> = {};
    allStats.forEach((st) => {
      playerTotalPointsMap[st.player_id] = (playerTotalPointsMap[st.player_id] || 0) + (st.total_match_points || 0);
    });

    const standings: BgmiTeamStanding[] = teams.map((team) => {
      const teamSquad = (squadData || []).filter((sm: any) => sm.team_id === team.id);

      let totalPoints = 0;
      let iglName: string | null = null;

      teamSquad.forEach((sm: any) => {
        const pName = sm.master_players?.name || 'Player';
        const role = sm.leadership_role || 'NONE';

        if (role === 'IGL' || sm.multiplier === 2.0) {
          iglName = pName;
        }

        const playerPts = playerTotalPointsMap[sm.player_id] || 0;
        totalPoints += playerPts;
      });

      return {
        team_id: team.id,
        team_name: team.team_name,
        manager_id: team.manager_id,
        manager_username: team.manager_username,
        total_fantasy_points: Math.round(totalPoints * 10) / 10,
        players_count: team.players_count,
        igl_name: iglName,
      };
    });

    standings.sort((a, b) => b.total_fantasy_points - a.total_fantasy_points);
    return standings;
  } catch (err) {
    console.error('Error calculating BGMI standings:', err);
    return [];
  }
}

/* ==========================================
   FREE FIRE FANTASY DB HELPERS
========================================== */

export async function fetchFreeFireMatchesFromDb(leagueId: string): Promise<FreeFireMatch[]> {
  try {
    const { data, error } = await supabase
      .from('free_fire_matches')
      .select('*')
      .eq('league_id', leagueId)
      .order('match_number', { ascending: true });

    if (error) {
      console.warn('Supabase fetch Free Fire matches warning, using local storage:', error.message);
      const local = localStorage.getItem(`ff_matches_${leagueId}`);
      return local ? JSON.parse(local) : [];
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching Free Fire matches:', err);
    const local = localStorage.getItem(`ff_matches_${leagueId}`);
    return local ? JSON.parse(local) : [];
  }
}

export async function createFreeFireMatchInDb(
  leagueId: string,
  matchNumber: number,
  mapName: string
): Promise<FreeFireMatch> {
  const newMatch: FreeFireMatch = {
    id: 'ff_match_' + Date.now(),
    league_id: leagueId,
    match_number: matchNumber,
    map_name: mapName,
    match_date: new Date().toISOString(),
    is_finalized: false,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('free_fire_matches')
      .insert({
        league_id: leagueId,
        match_number: matchNumber,
        map_name: mapName,
      })
      .select()
      .single();

    if (error) {
      console.warn('Supabase create Free Fire match warning, using local storage fallback:', error.message);
      const localMatches = await fetchFreeFireMatchesFromDb(leagueId);
      localMatches.push(newMatch);
      localStorage.setItem(`ff_matches_${leagueId}`, JSON.stringify(localMatches));
      return newMatch;
    }
    return data;
  } catch (err) {
    console.error('Error creating Free Fire match:', err);
    const localMatches = await fetchFreeFireMatchesFromDb(leagueId);
    localMatches.push(newMatch);
    localStorage.setItem(`ff_matches_${leagueId}`, JSON.stringify(localMatches));
    return newMatch;
  }
}

export async function fetchFreeFirePlayerStatsFromDb(
  leagueId: string,
  matchId?: string
): Promise<FreeFirePlayerStat[]> {
  try {
    let query = supabase.from('free_fire_player_stats').select('*').eq('league_id', leagueId);
    if (matchId) {
      query = query.eq('match_id', matchId);
    }
    const { data, error } = await query;
    if (error) {
      console.warn('Supabase fetch Free Fire player stats warning:', error.message);
      const local = localStorage.getItem(`ff_stats_${leagueId}`);
      const statsList: FreeFirePlayerStat[] = local ? JSON.parse(local) : [];
      return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching Free Fire player stats:', err);
    const local = localStorage.getItem(`ff_stats_${leagueId}`);
    const statsList: FreeFirePlayerStat[] = local ? JSON.parse(local) : [];
    return matchId ? statsList.filter((s) => s.match_id === matchId) : statsList;
  }
}

export async function saveFreeFirePlayerStatInDb(
  statPayload: Omit<FreeFirePlayerStat, 'id' | 'created_at'>
): Promise<{ success: boolean; data?: FreeFirePlayerStat; error?: string }> {
  const record: FreeFirePlayerStat = {
    ...statPayload,
    id: 'ff_stat_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('free_fire_player_stats')
      .upsert(statPayload, { onConflict: 'match_id,player_id' })
      .select()
      .single();

    if (error) {
      console.warn('Supabase Free Fire player stat save warning, storing locally:', error.message);
      const local = localStorage.getItem(`ff_stats_${statPayload.league_id}`);
      let statsList: FreeFirePlayerStat[] = local ? JSON.parse(local) : [];
      statsList = statsList.filter(
        (s) => !(s.match_id === statPayload.match_id && s.player_id === statPayload.player_id)
      );
      statsList.push(record);
      localStorage.setItem(`ff_stats_${statPayload.league_id}`, JSON.stringify(statsList));
      return { success: true, data: record };
    }
    return { success: true, data };
  } catch (err: any) {
    console.error('Error saving Free Fire player stat:', err);
    return { success: false, error: err.message };
  }
}

export async function finalizeFreeFireMatchInDb(
  matchId: string,
  leagueId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('free_fire_matches')
      .update({ is_finalized: true })
      .eq('id', matchId);

    if (error) {
      console.warn('Finalize Free Fire match Supabase warning, updating local storage:', error.message);
    }
    const matches = await fetchFreeFireMatchesFromDb(leagueId);
    const updated = matches.map((m) => (m.id === matchId ? { ...m, is_finalized: true } : m));
    localStorage.setItem(`ff_matches_${leagueId}`, JSON.stringify(updated));

    return { success: true };
  } catch (err: any) {
    console.error('Error finalizing Free Fire match:', err);
    return { success: false, error: err.message };
  }
}

export interface FreeFireTeamStanding {
  team_id: string;
  team_name: string;
  manager_id: string;
  manager_username: string;
  total_fantasy_points: number;
  players_count: number;
  igl_name: string | null;
}

export async function fetchFreeFireStandingsFromDb(leagueId: string): Promise<FreeFireTeamStanding[]> {
  try {
    const teams = await fetchTeamsWithManagersFromDb(leagueId);

    const { data: squadData } = await supabase
      .from('squad_members')
      .select(`
        id,
        team_id,
        player_id,
        leadership_role,
        multiplier,
        is_active_lineup,
        master_players (
          name,
          role
        )
      `)
      .eq('league_id', leagueId);

    const allStats = await fetchFreeFirePlayerStatsFromDb(leagueId);

    const playerTotalPointsMap: Record<string, number> = {};
    allStats.forEach((st) => {
      playerTotalPointsMap[st.player_id] = (playerTotalPointsMap[st.player_id] || 0) + (st.total_match_points || 0);
    });

    const standings: FreeFireTeamStanding[] = teams.map((team) => {
      const teamSquad = (squadData || []).filter((sm: any) => sm.team_id === team.id);

      let totalPoints = 0;
      let iglName: string | null = null;

      teamSquad.forEach((sm: any) => {
        const pName = sm.master_players?.name || 'Player';
        const role = sm.leadership_role || 'NONE';

        if (role === 'IGL' || sm.multiplier === 2.0) {
          iglName = pName;
        }

        const playerPts = playerTotalPointsMap[sm.player_id] || 0;
        totalPoints += playerPts;
      });

      return {
        team_id: team.id,
        team_name: team.team_name,
        manager_id: team.manager_id,
        manager_username: team.manager_username,
        total_fantasy_points: Math.round(totalPoints * 100) / 100,
        players_count: team.players_count,
        igl_name: iglName,
      };
    });

    standings.sort((a, b) => b.total_fantasy_points - a.total_fantasy_points);
    return standings;
  } catch (err) {
    console.error('Error calculating Free Fire standings:', err);
    return [];
  }
}

export interface DbDraftSession {
  id: string;
  league_id: string;
  current_pick_number: number;
  current_team_id: string;
  draft_order: string[]; // UUIDs
  current_round: number;
  pick_timer_seconds: number;
  timer_expires_at: string | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
}

export interface DbDraftPick {
  id: string;
  draft_session_id: string;
  team_id: string;
  player_id: string;
  pick_number: number;
  round_number: number;
  selection_method: 'MANUAL' | 'AUTO_TIMEOUT';
  selected_at: string;
}

export async function startDraftSessionInDb(leagueId: string) {
  const { data, error } = await supabase.rpc('start_draft_session', { p_league_id: leagueId });
  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

export async function makeDraftPickInDb(leagueId: string, playerId: string) {
  const { data, error } = await supabase.rpc('make_draft_pick', { p_league_id: leagueId, p_player_id: playerId });
  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

export async function autoTimeoutDraftPickInDb(leagueId: string) {
  const { data, error } = await supabase.rpc('auto_timeout_draft_pick', { p_league_id: leagueId });
  if (error) return { success: false, error: error.message };
  return { success: true, data };
}

export function subscribeToDraftRoom(
  leagueId: string,
  sessionId: string,
  onSessionUpdate: (session: DbDraftSession) => void,
  onPickMade: (pick: DbDraftPick) => void
) {
  const channel = supabase
    .channel(`league-draft-${leagueId}`)
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'draft_sessions', filter: `league_id=eq.${leagueId}` },
      (payload) => {
        if (payload.new) {
          onSessionUpdate(payload.new as DbDraftSession);
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'draft_picks', filter: `draft_session_id=eq.${sessionId}` },
      (payload) => {
        if (payload.new) {
          onPickMade(payload.new as DbDraftPick);
        }
      }
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchFootballPlayerByIdFromDb(
  playerId: string
): Promise<any | null> {
  const { data, error } = await supabase
    .from('football_players')
    .select('*, football_teams(name)')
    .eq('id', playerId)
    .single();

  if (error) {
    console.error(`[fetchFootballPlayerByIdFromDb] Error:`, error);
    return null;
  }
  return data;
}









