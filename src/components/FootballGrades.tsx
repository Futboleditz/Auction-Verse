import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, X } from 'lucide-react';
import { Component, GRADE_VERSION, GradeReport, TeamGrade } from '../lib/footballGrades';
import { useFootballGrades } from '../lib/useFootballGrades';

const labels: Record<Component, string> = { strength: 'Squad Strength', value: 'Value', balance: 'Balance', starPower: 'Star Power', depth: 'Depth' };

export function GradeCard({ grade }: { grade: TeamGrade }) {
  return <article className="w-full rounded-2xl border border-blue-400/25 bg-[#101923] p-5 text-slate-100 sm:p-7">
    <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.16em]"><span className="text-blue-400">AuctionVerse</span><span className="text-slate-400">{grade.live ? 'Live Grade' : `${grade.mode === 'DRAFT' ? 'Draft' : 'Auction'} Grade`}</span></div>
    <h3 className="mt-6 break-words text-2xl font-semibold">{grade.teamName}</h3>
    <div className="my-6 flex items-end justify-between gap-4"><div className="text-7xl font-semibold tracking-tight text-blue-400">{grade.letter}</div><div className="text-right"><div className="font-mono text-3xl">{grade.overall}<span className="text-base text-slate-500">/100</span></div><div className="mt-1 text-xs text-slate-400">Squad evaluation</div></div></div>
    <div className="mb-6 flex items-center justify-between rounded-lg border border-blue-400/20 bg-blue-500/10 px-4 py-3"><span className="text-xs font-semibold uppercase tracking-wider text-blue-300">Power Rank #{grade.rank}</span><span className="font-mono text-sm">{grade.powerScore.toFixed(1)}</span></div>
    <dl className="space-y-3">{(Object.keys(labels) as Component[]).map(key => <div key={key}><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><dt className="text-slate-300">{labels[key]}</dt><dd className="font-mono">{grade.components[key] ?? 'Unavailable'}</dd></div>{grade.components[key] !== null && <div className="h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-blue-500" style={{ width: `${grade.components[key]}%` }} /></div>}</div>)}</dl>
    <p className="mt-6 border-t border-slate-700/60 pt-4 text-sm leading-6 text-slate-300">{grade.explanation}</p>
    <div className="mt-4 flex flex-wrap justify-between gap-2 text-[10px] text-slate-500"><span>{Math.round(grade.coverage * 100)}% performance coverage</span><span>auctionverse.in</span></div>
  </article>;
}

export function GradeDetails({ grade, onClose }: { grade: TeamGrade; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => { element?.close(); previous?.focus(); };
  }, []);
  return <dialog ref={dialog} aria-label={`${grade.teamName} grade details`} onCancel={onClose} className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,480px)] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0b1119] p-3 text-slate-100 backdrop:bg-black/75">
    <div className="mb-3 flex items-center justify-between gap-2 px-1"><p className="text-xs text-slate-400">Screenshot this card to share it.</p><button autoFocus onClick={onClose} aria-label="Close grade details" className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-blue-400"><X className="h-5 w-5" /></button></div>
    <GradeCard grade={grade} />
    <p className="px-2 pt-3 text-xs leading-5 text-slate-400">Sharing a screenshot shares the information visible on this card. No public league link is created.</p>
    <details className="px-2 py-4 text-xs text-slate-400"><summary className="cursor-pointer text-slate-200">How this grade and rank were calculated</summary>
      <p className="mt-3">{GRADE_VERSION}. Grade weights: {(Object.keys(labels) as Component[]).map(k => `${labels[k]} ${Math.round(grade.weights[k] * 1000) / 10}%`).join(' · ')}.</p>
      <p className="mt-2">Power rank: {Math.round(grade.rankingWeights.squad * 100)}% squad · {Math.round(grade.rankingWeights.fantasy * 100)}% fantasy results · {Math.round(grade.rankingWeights.h2h * 100)}% completed H2H. {grade.rankedGameweeks} gameweeks with recorded results for all ranked teams.</p>
      <ul className="mt-3 list-disc space-y-2 pl-4">{grade.notes.map(note => <li key={note}>{note}</li>)}</ul>
      <p className="mt-3">Performance uses average fantasy points per appearance from completed fixtures in this competition over the last 365 days. Strength averages league player percentiles; Star Power averages the best three. Balance checks conventional football formations; Depth measures reserves, drop-off and positional coverage. {grade.mode === 'DRAFT' ? 'Value compares recorded performance with actual draft order.' : 'Value compares performance per unit of positive acquisition price.'} Grades describe the current roster and may change after trades or new results.</p>
    </details>
  </dialog>;
}

export function PowerRankings({ report }: { report: GradeReport }) {
  const [selected, setSelected] = useState<string | null>(null);
  const grade = report.grades.find(g => g.teamId === selected);
  return <div className="space-y-5">
    <div><div className="text-[10px] font-semibold uppercase tracking-widest text-blue-400">League intelligence</div><h2 className="mt-1 text-2xl font-semibold text-white">Manager Power Rankings</h2><p className="mt-2 text-sm text-slate-400">Current squads, real performance. Open a team for its grade and a screenshot-ready card.</p></div>
    <div className="space-y-2">{report.grades.map(g => <button key={g.teamId} onClick={() => setSelected(g.teamId)} className="flex w-full items-center gap-3 rounded-xl border border-slate-700/70 bg-[#131d29] p-4 text-left transition hover:border-blue-500 focus-visible:outline-2 focus-visible:outline-blue-400 sm:gap-5">
      <span className="w-9 shrink-0 font-mono text-xl text-blue-400">#{g.rank}</span><span className="min-w-0 flex-1"><span className="block break-words font-semibold text-slate-100">{g.teamName}</span><span className="mt-1 block text-xs text-slate-400">{g.live ? 'Live Grade' : g.mode === 'DRAFT' ? 'Draft Grade' : 'Auction Grade'} · {g.overall}/100</span></span><span className="text-2xl font-semibold text-blue-300">{g.letter}</span><span className="w-14 text-right"><span className="block font-mono text-lg text-white">{g.powerScore.toFixed(1)}</span><span className="text-[10px] text-slate-500">Power</span></span>
    </button>)}</div>
    {report.unavailable.length > 0 && <details className="text-xs text-slate-400"><summary className="cursor-pointer">{report.unavailable.length} teams not yet gradeable</summary><ul className="mt-3 space-y-2">{report.unavailable.map(t=><li key={t.teamId}>{t.teamName}: {t.reason}</li>)}</ul></details>}
    <p className="text-xs text-slate-500">Updates every 30 seconds while this view is open. Rankings are relative to this league; no movement history is inferred.</p>
    {grade && <GradeDetails key={grade.teamId} grade={grade} onClose={() => setSelected(null)} />}
  </div>;
}

export function TeamGradeSummary({ leagueId, teamId, enabled }: { leagueId: string; teamId: string; enabled: boolean }) {
  const { report, error, loading } = useFootballGrades(leagueId, enabled);
  const [open, setOpen] = useState(false);
  const grade = report?.grades.find(g=>g.teamId===teamId);
  if (!enabled || !teamId) return null;
  if (!grade) return <p className="mb-4 rounded-lg border border-slate-700/60 bg-[#131d29] p-4 text-xs text-slate-400">{loading ? 'Loading squad evaluation…' : error || report?.unavailable.find(t=>t.teamId===teamId)?.reason || 'Grade unavailable for this squad.'}</p>;
  return <div className="mb-5"><button onClick={()=>setOpen(true)} className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-blue-400/25 bg-blue-500/5 p-4 text-left text-slate-200 hover:border-blue-500"><BarChart3 className="h-5 w-5 text-blue-400"/><span className="flex-1 text-sm">{grade.live ? 'Live Grade' : grade.mode === 'DRAFT' ? 'Draft Grade' : 'Auction Grade'} <strong className="ml-2 text-blue-300">{grade.letter} · {grade.overall}/100</strong></span><span className="text-xs">Power #{grade.rank} · View card</span></button>{open && <GradeDetails key={grade.teamId} grade={grade} onClose={()=>setOpen(false)}/>}</div>;
}
