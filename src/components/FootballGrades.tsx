import React, { useEffect, useRef, useState } from 'react';
import { BarChart3, X } from 'lucide-react';
import { Component, GRADE_VERSION, GradeReport, TeamGrade } from '../lib/footballGrades';
import { useFootballGrades } from '../lib/useFootballGrades';

const labels: Record<Component, string> = { strength: 'Squad Strength', value: 'Value', balance: 'Balance', starPower: 'Star Power', depth: 'Depth' };

export function GradeCard({ grade }: { grade: TeamGrade }) {
  return <article className="w-full rounded-none border border-[#29d39c]/25 bg-[#101923] p-5 text-[#f5f8ff] sm:p-7">
    <div className="flex items-center justify-between gap-3 text-[11px] font-bold normal-case tracking-normal"><span className="text-[#29d39c]">AuctionVerse</span><span className="text-[#a8b4ca]">{grade.live ? 'Live Grade' : `${grade.mode === 'DRAFT' ? 'Draft' : 'Auction'} Grade`}</span></div>
    <h3 className="mt-6 break-words av-card-title">{grade.teamName}</h3>
    <div className="my-6 flex items-end justify-between gap-4"><div className="text-7xl font-semibold tracking-tight text-[#29d39c]">{grade.letter}</div><div className="text-right"><div className="[font-family:var(--font-body)] tabular-nums text-3xl">{grade.overall}<span className="text-base text-[#8795b2]">/100</span></div><div className="mt-1 text-xs text-[#a8b4ca]">Squad evaluation</div></div></div>
    <div className="mb-6 flex items-center justify-between rounded-none border border-[#29d39c]/20 bg-[#29d39c]/10 px-4 py-3"><span className="text-xs font-semibold normal-case tracking-normal text-[#29d39c]">Power Rank #{grade.rank}</span><span className="[font-family:var(--font-body)] tabular-nums text-sm">{grade.powerScore.toFixed(1)}</span></div>
    <dl className="space-y-3">{(Object.keys(labels) as Component[]).map(key => <div key={key}><div className="mb-1.5 flex items-center justify-between gap-3 text-xs"><dt className="text-[#a8b4ca]">{labels[key]}</dt><dd className="[font-family:var(--font-body)] tabular-nums">{grade.components[key] ?? 'Unavailable'}</dd></div>{grade.components[key] !== null && <div className="h-1.5 overflow-hidden rounded-full bg-[#071a3a]"><div className="h-full rounded-full bg-[#29d39c]" style={{ width: `${grade.components[key]}%` }} /></div>}</div>)}</dl>
    <p className="mt-6 border-t border-[#17305e]/60 pt-4 text-[#a8b4ca] text-[13px] leading-6">{grade.explanation}</p>
    <div className="mt-4 flex flex-wrap justify-between gap-2 text-[11px] text-[#8795b2]"><span>{Math.round(grade.coverage * 100)}% performance coverage</span><span>auctionverse.in</span></div>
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
  return <dialog ref={dialog} aria-label={`${grade.teamName} grade details`} onCancel={onClose} className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,480px)] overflow-y-auto rounded-none border border-[#17305e] bg-[#071a3a] p-3 text-[#f5f8ff] backdrop:bg-black/75">
    <div className="mb-3 flex items-center justify-between gap-2 px-1"><p className="text-[#a8b4ca] text-[13px] leading-6">Screenshot this card to share it.</p><button autoFocus onClick={onClose} aria-label="Close grade details" className="rounded-none p-2 text-[#a8b4ca] hover:bg-[#071a3a] focus-visible:outline-2 focus-visible:outline-blue-400 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><X className="h-5 w-5" /></button></div>
    <GradeCard grade={grade} />
    <p className="px-2 pt-3 text-[#a8b4ca] text-[13px] leading-6">Sharing a screenshot shares the information visible on this card. No public league link is created.</p>
    <details className="px-2 py-4 text-xs text-[#a8b4ca]"><summary className="cursor-pointer text-[#f5f8ff]">How this grade and rank were calculated</summary>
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
    <div><div className="text-[11px] font-semibold normal-case tracking-normal text-[#29d39c]">League intelligence</div><h2 className="mt-1 text-white av-card-title">Manager Power Rankings</h2><p className="mt-2 text-[#a8b4ca] text-[13px] leading-6">Current squads, real performance. Open a team for its grade and a screenshot-ready card.</p></div>
    <div className="space-y-2">{report.grades.map(g => <button key={g.teamId} onClick={() => setSelected(g.teamId)} className="flex w-full items-center gap-3 rounded-none border border-[#17305e]/70 bg-[#0a1f45] p-4 text-left transition hover:border-[#29d39c] focus-visible:outline-2 focus-visible:outline-blue-400 sm:gap-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]">
      <span className="w-9 shrink-0 [font-family:var(--font-body)] tabular-nums text-xl text-[#29d39c]">#{g.rank}</span><span className="min-w-0 flex-1"><span className="block break-words font-semibold text-[#f5f8ff]">{g.teamName}</span><span className="mt-1 block text-xs text-[#a8b4ca]">{g.live ? 'Live Grade' : g.mode === 'DRAFT' ? 'Draft Grade' : 'Auction Grade'} · {g.overall}/100</span></span><span className="text-2xl font-semibold text-[#29d39c]">{g.letter}</span><span className="w-14 text-right"><span className="block [font-family:var(--font-body)] tabular-nums text-lg text-white">{g.powerScore.toFixed(1)}</span><span className="text-[11px] text-[#8795b2]">Power</span></span>
    </button>)}</div>
    {report.unavailable.length > 0 && <details className="text-xs text-[#a8b4ca]"><summary className="cursor-pointer">{report.unavailable.length} teams not yet gradeable</summary><ul className="mt-3 space-y-2">{report.unavailable.map(t=><li key={t.teamId}>{t.teamName}: {t.reason}</li>)}</ul></details>}
    <p className="text-[#8795b2] text-[13px] leading-6">Updates every 30 seconds while this view is open. Rankings are relative to this league; no movement history is inferred.</p>
    {grade && <GradeDetails key={grade.teamId} grade={grade} onClose={() => setSelected(null)} />}
  </div>;
}

export function TeamGradeSummary({ leagueId, teamId, enabled }: { leagueId: string; teamId: string; enabled: boolean }) {
  const { report, error, loading } = useFootballGrades(leagueId, enabled);
  const [open, setOpen] = useState(false);
  const grade = report?.grades.find(g=>g.teamId===teamId);
  if (!enabled || !teamId) return null;
  if (!grade) return <p className="mb-4 rounded-none border border-[#17305e]/60 bg-[#0a1f45] p-4 text-[#a8b4ca] text-[13px] leading-6">{loading ? 'Loading squad evaluation…' : error || report?.unavailable.find(t=>t.teamId===teamId)?.reason || 'Grade unavailable for this squad.'}</p>;
  return <div className="mb-5"><button onClick={()=>setOpen(true)} className="flex w-full flex-wrap items-center gap-3 rounded-none border border-[#29d39c]/25 bg-[#29d39c]/5 p-4 text-left text-[#f5f8ff] hover:border-[#29d39c] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c]"><BarChart3 className="h-5 w-5 text-[#29d39c]"/><span className="flex-1 text-sm">{grade.live ? 'Live Grade' : grade.mode === 'DRAFT' ? 'Draft Grade' : 'Auction Grade'} <strong className="ml-2 text-[#29d39c]">{grade.letter} · {grade.overall}/100</strong></span><span className="text-xs">Power #{grade.rank} · View card</span></button>{open && <GradeDetails key={grade.teamId} grade={grade} onClose={()=>setOpen(false)}/>}</div>;
}
