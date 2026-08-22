import React, { useState, useEffect } from 'react';
import { User as SupabaseUser } from '@supabase/supabase-js';
import { AppShell } from './components/layout/AppShell';
import { Dashboard } from './components/Dashboard';
import { TournamentPage, TournamentSelection } from './components/TournamentPage';
import { AuctionLeaguePage } from './components/AuctionLeaguePage';
import { AuctionRoom } from './components/AuctionRoom';
import { AuctionPreviousButton } from './components/AuctionPreviousButton';
import { AuctionRecentBidding } from './components/AuctionRecentBidding';
import { CaptainViceCaptainSelection } from './components/CaptainViceCaptainSelection';
import { DraftRoom } from './components/DraftRoom';
import { RulesView } from './components/RulesView';
import { PlayerCatalog } from './components/PlayerCatalog';
import { TeamRoster } from './components/TeamRoster';
import { AuctionSummary } from './components/AuctionSummary';
import { FootballFantasyView } from './components/FootballFantasyView';
import { CricketFantasyView } from './components/CricketFantasyView';
import { BgmiFantasyView } from './components/BgmiFantasyView';
import { FreeFireFantasyView } from './components/FreeFireFantasyView';
import { UniversalPerformanceExplorer } from './components/UniversalPerformanceExplorer';
import { LeagueHub } from './components/LeagueHub';
import { LeagueLobby } from './components/LeagueLobby';
import { CommissionerSettings } from './components/CommissionerSettings';
import { UserSettings } from './components/UserSettings';
import { CreateLeagueModal } from './components/CreateLeagueModal';
import { JoinLeagueModal } from './components/JoinLeagueModal';
import { UserAuthModal } from './components/UserAuthModal';
import { League, Player, Team } from './types';
import { supabase, ensureUserProfile, Profile } from './lib/supabase';
import { fetchLeaguesFromDb, createLeagueInDb, DbLeague, fetchUserTeamInLeagueFromDb } from './lib/db';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [selectedTournament, setSelectedTournament] = useState<TournamentSelection | null>(null);
  const [leagues, setLeagues] = useState<League[]>([]);
  const [activeLeagueId, setActiveLeagueId] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [players] = useState<Player[]>([]);
  const [isCreateLeagueOpen, setIsCreateLeagueOpen] = useState<boolean>(false);
  const [isJoinLeagueOpen, setIsJoinLeagueOpen] = useState<boolean>(false);
  const [joinInviteCode, setJoinInviteCode] = useState<string>('');
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (session?.user) ensureUserProfile(session.user).then((p) => { if (p) setProfile(p); });
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) { const p = await ensureUserProfile(currentUser); if (p) setProfile(p); }
      else setProfile(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const refreshLeaguesList = async () => {
    try {
      const dbLeagues = await fetchLeaguesFromDb();
      if (dbLeagues && dbLeagues.length > 0) {
        const mappedLeagues: League[] = dbLeagues.map((dl: any) => ({
          id: dl.id,
          name: dl.name,
          sport: dl.sport === 'FOOTBALL' ? 'Football' : dl.sport === 'BGMI' ? 'BGMI' : dl.sport === 'FREE_FIRE' ? 'Free Fire' : 'Cricket',
          inviteCode: dl.invite_code,
          status: dl.status,
          mode: dl.mode,
          auctionMode: dl.auction_mode || 'LIVE',
          commissionerId: dl.commissioner_id,
          totalBudgetPerTeam: Number(dl.total_budget_per_team),
          maxSquadSize: dl.max_squad_size,
          minBidIncrement: Number(dl.min_bid_increment),
          teamsCount: dl.joined_teams_count || 0,
          maxTeams: dl.max_teams,
          createdAt: dl.created_at,
          footballCompetitionId: dl.football_competition_id,
          tradesEnabled: dl.trades_enabled !== undefined ? dl.trades_enabled : true,
          waiversEnabled: dl.waivers_enabled !== undefined ? dl.waivers_enabled : true,
          scoringRosterType: dl.scoring_roster_type || 'TOP_11',
          footballScoringRuleset: dl.football_scoring_ruleset || 'CLASSIC_FPL',
          leadershipChangePolicy: dl.leadership_change_policy || 'UNLIMITED',
          leadershipChangeLimit: Number(dl.leadership_change_limit || 1),
          leadershipSelectionOpen: dl.leadership_selection_open || false,
        } as any));
        setLeagues(mappedLeagues);
        return mappedLeagues;
      }
      setLeagues([]);
    } catch (err) {
      console.error('[App] Error refreshing leagues list:', err);
    }
    return [];
  };

  useEffect(() => { refreshLeaguesList().then((loadedLeagues) => { if (loadedLeagues?.length) setActiveLeagueId(loadedLeagues[0].id); }); }, []);

  const handleOpenJoinLeague = (code?: string) => { setJoinInviteCode(code || ''); setIsJoinLeagueOpen(true); };
  const handleSuccessJoined = async () => { await refreshLeaguesList(); if (selectedTournament) setCurrentTab('tournament'); else setCurrentTab('leagues'); };
  const activeLeague = leagues.find((l) => l.id === activeLeagueId) || null;

  useEffect(() => {
    let cancelled = false;
    const loadMyTeam = async () => {
      if (!activeLeague?.id || !user?.id) { setTeams([]); return; }
      const row = await fetchUserTeamInLeagueFromDb(activeLeague.id, user.id);
      if (cancelled) return;
      if (!row) { setTeams([]); return; }
      const mapped: Team = {
        id: row.id,
        leagueId: row.league_id,
        managerName: profile?.username || user.email?.split('@')[0] || 'Manager',
        teamName: row.team_name,
        avatar: row.team_logo_url || '',
        budget: Number(row.budget || 0),
        remainingBudget: Number(row.remaining_budget || 0),
        playersCount: Number(row.players_count || 0),
        maxPlayers: activeLeague.maxSquadSize,
        playerIds: [],
        isReady: Boolean(row.is_ready),
      };
      setTeams([mapped]);
    };
    loadMyTeam();
    return () => { cancelled = true; };
  }, [activeLeague?.id, activeLeague?.maxSquadSize, user?.id, user?.email, profile?.username]);

  useEffect(() => {
    if (!activeLeague) return;
    const leadershipOpen = Boolean((activeLeague as any).leadershipSelectionOpen);
    if (leadershipOpen && currentTab !== 'leadership') setCurrentTab('leadership');
  }, [activeLeague, currentTab]);

  const activeLeagueForDraft: DbLeague | null = activeLeague ? ({
    ...activeLeague,
    commissioner_id: activeLeague.commissionerId,
    football_competition_id: activeLeague.footballCompetitionId ?? null,
    max_squad_size: activeLeague.maxSquadSize,
    sport: activeLeague.sport === 'Football' ? 'FOOTBALL' : activeLeague.sport === 'BGMI' ? 'BGMI' : activeLeague.sport === 'Free Fire' ? 'FREE_FIRE' : 'CRICKET',
  } as unknown as DbLeague) : null;
  const myTeam = teams[0] || null;

  const handleCreateLeague = async (newLeague: League) => {
    const sportDbMap: Record<string, 'FOOTBALL' | 'CRICKET' | 'BGMI' | 'FREE_FIRE'> = { Football: 'FOOTBALL', Cricket: 'CRICKET', BGMI: 'BGMI', 'Free Fire': 'FREE_FIRE' };
    const dbSport = sportDbMap[newLeague.sport] || 'CRICKET';
    const savedDbLeague = await createLeagueInDb({
      name: newLeague.name,
      sport: dbSport,
      invite_code: newLeague.inviteCode,
      status: 'UPCOMING',
      mode: newLeague.mode || 'AUCTION',
      auction_mode: newLeague.auctionMode || 'LIVE',
      total_budget_per_team: newLeague.totalBudgetPerTeam || 100,
      base_player_price: 1.00,
      min_bid_increment: newLeague.minBidIncrement || 0.5,
      max_squad_size: newLeague.maxSquadSize || 15,
      max_teams: newLeague.maxTeams || 8,
      reauction_enabled: true,
      scoring_roster_type: newLeague.scoringRosterType || 'TOP_11',
      football_scoring_ruleset: newLeague.footballScoringRuleset || 'CLASSIC_FPL',
      leadership_change_policy: newLeague.leadershipChangePolicy || 'UNLIMITED',
      leadership_change_limit: newLeague.leadershipChangePolicy === 'ONCE_PER_WEEK' ? 1 : (newLeague.leadershipChangeLimit || 1),
      trades_enabled: newLeague.tradesEnabled !== undefined ? newLeague.tradesEnabled : true,
      waivers_enabled: newLeague.waiversEnabled !== undefined ? newLeague.waiversEnabled : true,
      esports_active_count: 5,
      default_waiver_budget: 100.00,
      weekly_waiver_limit: 4,
      waiver_lock_hours: 24,
      football_competition_id: newLeague.footballCompetitionId,
    } as any);
    if (!savedDbLeague) throw new Error('Failed to create league.');

    if (newLeague.sport === 'Football' && newLeague.mode === 'AUCTION') {
      if (!newLeague.initialPlayerPoolIds?.length) throw new Error('Select at least one player for the auction pool.');
      const { error: poolError } = await supabase.rpc('save_league_player_pool', { p_league_id: savedDbLeague.id, p_player_ids: newLeague.initialPlayerPoolIds });
      if (poolError) throw poolError;
    }

    const createdLeagueObj: League = { ...newLeague, id: savedDbLeague.id, commissionerId: savedDbLeague.commissioner_id, status: 'UPCOMING' };
    setLeagues((prev) => [createdLeagueObj, ...prev]);
    setActiveLeagueId(createdLeagueObj.id);
    setCurrentTab('lobby');
  };

  const openTournament = (tournament: TournamentSelection) => { setSelectedTournament(tournament); setCurrentTab('tournament'); };
  const setTab = (tab: string) => { if (tab === 'dashboard') setSelectedTournament(null); setCurrentTab(tab); };

  const renderFantasy = () => {
    if (!activeLeague) return null;
    const sport = (activeLeague.sport || '').toUpperCase().replace(' ', '_');
    if (sport.includes('CRICKET')) {
      return <div className="space-y-5"><CricketFantasyView activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} /><UniversalPerformanceExplorer leagueId={activeLeague.id} sport="CRICKET" mode={activeLeague.mode} /></div>;
    }
    if (sport.includes('BGMI')) {
      return <div className="space-y-5"><BgmiFantasyView activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} /><UniversalPerformanceExplorer leagueId={activeLeague.id} sport="BGMI" mode={activeLeague.mode} /></div>;
    }
    if (sport.includes('FREE_FIRE')) {
      return <div className="space-y-5"><FreeFireFantasyView activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} /><UniversalPerformanceExplorer leagueId={activeLeague.id} sport="FREE_FIRE" mode={activeLeague.mode} /></div>;
    }
    return <FootballFantasyView activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} />;
  };

  return (
    <AppShell activeTab={currentTab} setCurrentTab={setTab} activeLeague={activeLeague} leagues={leagues} setActiveLeagueId={setActiveLeagueId} myTeam={myTeam} onOpenCreateLeague={() => setIsCreateLeagueOpen(true)} onOpenJoinLeague={handleOpenJoinLeague} user={user} profile={profile} onOpenAuthModal={() => setIsAuthModalOpen(true)}>
      {currentTab === 'dashboard' && <Dashboard activeLeague={activeLeague} teams={teams} myTeam={myTeam} players={players} setCurrentTab={setTab} onOpenCreateLeague={() => setIsCreateLeagueOpen(true)} onOpenJoinLeague={handleOpenJoinLeague} user={user} profile={profile} setActiveLeagueId={setActiveLeagueId} onOpenTournament={openTournament} />}
      {currentTab === 'tournament' && selectedTournament && <TournamentPage tournament={selectedTournament} user={user} onBack={() => { setSelectedTournament(null); setCurrentTab('dashboard'); }} onCreateLeague={() => setIsCreateLeagueOpen(true)} onJoinLeague={() => handleOpenJoinLeague()} setCurrentTab={setTab} setActiveLeagueId={setActiveLeagueId} />}
      {currentTab === 'auction-league' && activeLeague && <AuctionLeaguePage activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} onBackToTournament={() => setCurrentTab(selectedTournament ? 'tournament' : 'dashboard')} />}
      {currentTab === 'lobby' && activeLeague && <LeagueLobby activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} onUpdateLeagueInState={(updated) => setLeagues((prev) => prev.map((l) => l.id === updated.id ? { ...l, ...updated } : l))} />}
      {currentTab === 'settings' && <UserSettings user={user} profile={profile} activeLeague={activeLeague} leagues={leagues} onOpenAuthModal={() => setIsAuthModalOpen(true)} setCurrentTab={setTab} />}
      {currentTab === 'league-settings' && activeLeague && <CommissionerSettings activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} onUpdateLeagueInState={(updated) => setLeagues((prev) => prev.map((l) => l.id === updated.id ? { ...l, ...updated } : l))} />}
      {currentTab === 'auction' && activeLeague && <><AuctionPreviousButton activeLeague={activeLeague} user={user} /><AuctionRoom activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} onLeagueUpdated={refreshLeaguesList} /><AuctionRecentBidding leagueId={activeLeague.id} /></>}
      {currentTab === 'leadership' && activeLeague && <CaptainViceCaptainSelection activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} onLeagueUpdated={refreshLeaguesList} />}
      {currentTab === 'draft' && activeLeagueForDraft && <DraftRoom activeLeague={activeLeagueForDraft} user={user} profile={profile} setCurrentTab={setTab} onLeagueUpdated={refreshLeaguesList} />}
      {currentTab === 'rules' && activeLeague && <RulesView activeLeague={activeLeague} />}
      {currentTab === 'catalog' && <PlayerCatalog players={players} onNominatePlayer={() => {}} setCurrentTab={setTab} />}
      {currentTab === 'roster' && activeLeague && <TeamRoster activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} />}
      {currentTab === 'summary' && activeLeague && <AuctionSummary activeLeague={activeLeague} user={user} profile={profile} setCurrentTab={setTab} />}
      {currentTab === 'fantasy' && renderFantasy()}
      {currentTab === 'leagues' && <LeagueHub leagues={leagues} activeLeagueId={activeLeagueId || ''} setActiveLeagueId={setActiveLeagueId} onOpenCreateLeague={() => setIsCreateLeagueOpen(true)} onOpenJoinLeague={handleOpenJoinLeague} setCurrentTab={setTab} />}
      <CreateLeagueModal isOpen={isCreateLeagueOpen} onClose={() => setIsCreateLeagueOpen(false)} onCreateLeague={handleCreateLeague} presetCompetition={selectedTournament ? { id: selectedTournament.id, name: selectedTournament.name } : null} />
      <JoinLeagueModal isOpen={isJoinLeagueOpen} onClose={() => setIsJoinLeagueOpen(false)} user={user} onOpenAuthModal={() => setIsAuthModalOpen(true)} onSuccessJoined={handleSuccessJoined} initialInviteCode={joinInviteCode} />
      <UserAuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} user={user} profile={profile} onProfileUpdated={(updatedProfile) => setProfile(updatedProfile)} />
    </AppShell>
  );
}
