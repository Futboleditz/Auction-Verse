import React from 'react';
import { ArrowRight, CircleDollarSign, Gavel, ShieldCheck, Trophy, Users, Zap } from 'lucide-react';

type LandingPageProps = {
  onOpenAuthModal: () => void;
};

const Feature = ({ icon: Icon, title, copy }: { icon: React.ElementType; title: string; copy: string }) => (
  <div className="group border border-white/10 bg-white/[0.025] p-5 transition hover:border-[#B7FF1A]/35 hover:bg-white/[0.04]">
    <div className="mb-4 grid h-10 w-10 place-items-center border border-[#B7FF1A]/30 bg-[#B7FF1A]/10 text-[#B7FF1A]">
      <Icon className="h-5 w-5" />
    </div>
    <h3 className="text-sm font-black uppercase tracking-[0.08em] text-white">{title}</h3>
    <p className="mt-2 text-sm leading-6 text-white/55">{copy}</p>
  </div>
);

const AuctionMockup = () => (
  <div className="relative mx-auto w-full max-w-[560px]">
    <div className="absolute -left-10 top-10 h-64 w-64 rounded-full bg-[#B7FF1A]/10 blur-3xl" />
    <div className="absolute -right-12 bottom-4 h-52 w-52 rounded-full bg-[#B7FF1A]/10 blur-3xl" />

    <div className="relative border border-white/10 bg-[#0B0E0C]/95 p-4 shadow-2xl shadow-black/60 sm:p-6">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div>
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#B7FF1A]">Live Auction</div>
          <div className="mt-1 text-lg font-black text-white">Build your squad in real time</div>
        </div>
        <div className="flex items-center gap-2 border border-[#B7FF1A]/25 bg-[#B7FF1A]/10 px-3 py-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-[#B7FF1A]" />
          <span className="font-mono text-[10px] font-black text-[#B7FF1A]">LIVE</span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="border border-white/10 bg-white/[0.025] p-4">
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/40">Team wallet</div>
          <div className="mt-1 font-mono text-2xl font-black text-white">47 CR</div>
        </div>
        <div className="border border-white/10 bg-white/[0.025] p-4">
          <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/40">Time left</div>
          <div className="mt-1 font-mono text-2xl font-black text-[#B7FF1A]">00:18</div>
        </div>
      </div>

      <div className="mt-3 border border-[#B7FF1A]/20 bg-[#B7FF1A]/[0.06] p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/45">Current bid</div>
            <div className="mt-1 font-mono text-4xl font-black text-[#B7FF1A]">32 CR</div>
          </div>
          <div className="text-right">
            <div className="text-[9px] font-black uppercase tracking-[0.12em] text-white/40">Highest bidder</div>
            <div className="mt-1 text-sm font-black text-white">Team Alpha</div>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {[
          ['Team Alpha', '32 CR'],
          ['FC Legends', '30 CR'],
          ['Game Changers', '28 CR'],
          ['Pitch Kings', '26 CR'],
        ].map(([name, value], index) => (
          <div key={name} className={`flex items-center justify-between border px-4 py-3 ${index === 0 ? 'border-[#B7FF1A]/25 bg-[#B7FF1A]/10' : 'border-white/10 bg-white/[0.02]'}`}>
            <span className="text-xs font-bold text-white/80">{name}</span>
            <span className={`font-mono text-xs font-black ${index === 0 ? 'text-[#B7FF1A]' : 'text-white/55'}`}>{value}</span>
          </div>
        ))}
      </div>
    </div>

    <div className="absolute -bottom-7 -left-5 hidden w-40 rotate-[-7deg] border border-[#B7FF1A]/30 bg-[#10150D] p-3 shadow-xl shadow-black/50 sm:block">
      <div className="text-[9px] font-black uppercase tracking-[0.12em] text-[#B7FF1A]">Elite Playmaker</div>
      <div className="mt-2 text-3xl font-black text-white">91</div>
      <div className="text-[10px] font-black text-white/45">MID</div>
      <div className="mt-4 grid grid-cols-3 gap-1 text-center font-mono text-[9px] text-white/60">
        <span>82 PAC</span><span>85 SHO</span><span>92 PAS</span><span>90 DRI</span><span>65 DEF</span><span>78 PHY</span>
      </div>
    </div>
  </div>
);

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal }) => (
  <div className="min-h-screen bg-[#080A08] text-white">
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080A08]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-12">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center border border-[#B7FF1A]/30 bg-[#B7FF1A]/10 text-sm font-black text-[#B7FF1A]">AV</div>
          <div className="leading-none">
            <div className="text-sm font-black uppercase tracking-[0.08em]">Auction</div>
            <div className="mt-1 text-[10px] font-black uppercase tracking-[0.24em] text-[#B7FF1A]">Verse</div>
          </div>
        </div>
        <button onClick={onOpenAuthModal} className="inline-flex min-h-[42px] items-center gap-2 border border-[#B7FF1A] bg-[#B7FF1A] px-4 text-xs font-black uppercase tracking-[0.08em] text-black transition hover:bg-[#C5FF49]">
          Enter AuctionVerse <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </header>

    <main>
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_20%,rgba(183,255,26,0.10),transparent_30%),linear-gradient(to_bottom,transparent,rgba(183,255,26,0.025))]" />
        <div className="absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(255,255,255,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.12)_1px,transparent_1px)] [background-size:48px_48px]" />

        <div className="relative mx-auto grid min-h-[calc(100vh-64px)] max-w-[1400px] items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:px-12 lg:py-20">
          <div className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 border border-[#B7FF1A]/25 bg-[#B7FF1A]/10 px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-[#B7FF1A]">
              <Zap className="h-3.5 w-3.5" /> Fantasy sports. Reinvented.
            </div>
            <h1 className="text-5xl font-black uppercase leading-[0.91] tracking-[-0.045em] sm:text-6xl lg:text-7xl xl:text-[88px]">
              Bid. Build.<br />
              <span className="text-[#B7FF1A]">Compete.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white/60 sm:text-lg">
              The ultimate auction fantasy experience with friends. One budget, real auctions, no duplicate players.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button onClick={onOpenAuthModal} className="inline-flex min-h-[52px] items-center justify-center gap-2 border border-[#B7FF1A] bg-[#B7FF1A] px-6 text-sm font-black uppercase tracking-[0.08em] text-black transition hover:bg-[#C5FF49]">
                Start Playing <ArrowRight className="h-4 w-4" />
              </button>
              <a href="#how-it-works" className="inline-flex min-h-[52px] items-center justify-center border border-white/15 bg-white/[0.03] px-6 text-sm font-black uppercase tracking-[0.08em] text-white transition hover:border-white/30 hover:bg-white/[0.05]">
                How it works
              </a>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-px border border-white/10 bg-white/10 sm:grid-cols-4">
              {[
                ['Create', 'Your league'],
                ['Auction', 'Players'],
                ['Build', 'Your squad'],
                ['Compete', '& win'],
              ].map(([top, bottom]) => (
                <div key={top} className="bg-[#0B0E0C] px-4 py-4">
                  <div className="text-[9px] font-black uppercase tracking-[0.14em] text-[#B7FF1A]">{top}</div>
                  <div className="mt-1 text-xs font-black uppercase tracking-[0.05em] text-white/80">{bottom}</div>
                </div>
              ))}
            </div>
          </div>

          <AuctionMockup />
        </div>
      </section>

      <section id="how-it-works" className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 lg:px-12 lg:py-20">
        <div className="mb-10 max-w-2xl">
          <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#B7FF1A]">How AuctionVerse works</div>
          <h2 className="mt-3 text-3xl font-black uppercase tracking-[-0.02em] sm:text-4xl">Real auction strategy. Fantasy scoring.</h2>
          <p className="mt-3 text-sm leading-6 text-white/55">Create or join a private league, auction real players with a fixed budget, then compete using actual match performances.</p>
        </div>

        <div className="grid gap-px border border-white/10 bg-white/10 md:grid-cols-2 xl:grid-cols-4">
          <Feature icon={Users} title="Create your league" copy="Invite friends into a private football, cricket or esports league." />
          <Feature icon={Gavel} title="Auction players" copy="Bid live with one shared player pool. Every player can belong to only one team." />
          <Feature icon={ShieldCheck} title="Build your squad" copy="Choose your squad, captain and vice-captain, then manage your lineup." />
          <Feature icon={Trophy} title="Compete & win" copy="Real performances become fantasy points and update your league standings." />
        </div>
      </section>

      <section className="border-y border-white/10 bg-[#0B0E0C]">
        <div className="mx-auto grid max-w-[1400px] gap-px bg-white/10 px-4 sm:px-6 md:grid-cols-3 lg:px-12">
          <div className="bg-[#0B0E0C] py-8 md:px-8">
            <CircleDollarSign className="h-5 w-5 text-[#B7FF1A]" />
            <div className="mt-3 text-sm font-black uppercase">One budget</div>
            <p className="mt-2 text-sm text-white/50">Every manager has to make real trade-offs instead of stacking the same stars.</p>
          </div>
          <div className="bg-[#0B0E0C] py-8 md:px-8">
            <Gavel className="h-5 w-5 text-[#B7FF1A]" />
            <div className="mt-3 text-sm font-black uppercase">Real auctions</div>
            <p className="mt-2 text-sm text-white/50">Live bidding makes team-building competitive before the first match even starts.</p>
          </div>
          <div className="bg-[#0B0E0C] py-8 md:px-8">
            <ShieldCheck className="h-5 w-5 text-[#B7FF1A]" />
            <div className="mt-3 text-sm font-black uppercase">No duplicate players</div>
            <p className="mt-2 text-sm text-white/50">Once a player is sold, nobody else in that league can own them.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 lg:px-12 lg:py-20">
        <div className="flex flex-col items-start justify-between gap-6 border border-[#B7FF1A]/20 bg-[#B7FF1A]/[0.055] p-6 sm:p-8 lg:flex-row lg:items-center">
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.16em] text-[#B7FF1A]">Ready to enter?</div>
            <h2 className="mt-2 text-2xl font-black uppercase sm:text-3xl">Build the squad nobody else can copy.</h2>
          </div>
          <button onClick={onOpenAuthModal} className="inline-flex min-h-[50px] shrink-0 items-center gap-2 border border-[#B7FF1A] bg-[#B7FF1A] px-6 text-sm font-black uppercase tracking-[0.08em] text-black transition hover:bg-[#C5FF49]">
            Get Started <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </main>

    <footer className="border-t border-white/10">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-4 py-6 text-[10px] font-bold uppercase tracking-[0.12em] text-white/35 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-12">
        <span>© 2026 AuctionVerse</span>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <a href="/help/" className="hover:text-white">Help</a>
          <a href="/support/" className="hover:text-white">Support</a>
          <a href="/privacy/" className="hover:text-white">Privacy</a>
          <a href="/terms/" className="hover:text-white">Terms</a>
        </div>
      </div>
    </footer>
  </div>
);
