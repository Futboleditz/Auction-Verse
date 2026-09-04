import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { evaluateFootballLeague, GradeInput, GradeReport } from './footballGrades';

export function useFootballGrades(leagueId: string, enabled = true) {
  const [state, setState] = useState<{ leagueId: string; report: GradeReport | null; error: string | null; loading: boolean }>({ leagueId, report: null, error: null, loading: true });
  useEffect(() => {
    setState({ leagueId, report: null, error: null, loading: enabled });
    if (!enabled || !leagueId) return;
    let cancelled = false;
    let running = false;
    let revision = 0;
    let pending = false;
    let controller: AbortController | undefined;
    const refresh = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      if (running) { pending = true; return; }
      running = true;
      const current = revision;
      controller = new AbortController();
      try {
        const { data, error } = await supabase.rpc('get_football_grade_inputs', { p_league_id: leagueId }).abortSignal(controller.signal);
        if (cancelled || current !== revision) return;
        if (error) throw error;
        if (!data || data.league?.id !== leagueId) throw new Error('Invalid league response');
        const report = evaluateFootballLeague(data as GradeInput);
        setState({ leagueId, report, error: null, loading: false });
      } catch {
        if (!cancelled && current === revision) setState({ leagueId, report: null, error: 'Grades are unavailable. League membership and sufficient recorded data are required.', loading: false });
      } finally {
        running = false;
        if (pending && !cancelled) { pending = false; void refresh(); }
      }
    };
    void refresh();
    // One league per mounted view. Polling also catches DELETEs and tables not in Realtime.
    // Hidden tabs pause; no database triggers, queues, durable cache or public share routes.
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const { data: auth } = supabase.auth.onAuthStateChange(() => {
      revision += 1;
      controller?.abort();
      setState({ leagueId, report: null, error: null, loading: true });
      // Do not call another Supabase method synchronously inside the auth callback.
      window.setTimeout(() => { if (!cancelled) void refresh(); }, 0);
    });
    return () => {
      cancelled = true;
      controller?.abort();
      clearInterval(timer);
      auth.subscription.unsubscribe();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [leagueId, enabled]);
  return state.leagueId === leagueId && enabled ? state : { leagueId, report: null, error: null, loading: enabled };
}
