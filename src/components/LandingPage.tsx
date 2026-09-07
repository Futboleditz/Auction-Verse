import React from 'react';
import { ArrowRight, CircleDot, Gavel, ShieldCheck, Sparkles, Trophy, Users, Zap } from 'lucide-react';

type LandingPageProps = {
  onOpenAuthModal: () => void;
};

const StepCard = ({ step, title, copy }: { step: string; title: string; copy: string }) => (
  <div className="relative min-h-[280px] border border-[#17305e] bg-[#071a3a] p-5 shadow-[0_18px_35px_rgba(0,0,0,.22)]">
    <div className="flex items-center justify-between text-[11px] font-bold text-[#6f83ad]">
      <span>{step}</span>
      <span className="text-[#21d89b]">↗</span>
    </div>
    <h3 className="mt-8 text-center text-[18px] font-black leading-tight text-[#2de1aa]">{title}</h3>
    <p className="mx-auto mt-5 max-w-[240px] text-center text-[12px] leading-5 text-[#8290ad]">{copy}</p>
    <div className="absolute bottom-4 left-4 right-4 h-[78px] bg-[#8fa1c4]" />
  </div>
);

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal }) => (
  <main className="min-h-screen bg-[#061633] text-white">
    <header className="border-b border-[#0d3472] bg-[#03122f]">
      <div className="mx-auto flex h-[70px] max-w-[1512px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <button type="button" onClick={onOpenAuthModal} className="flex items-center gap-3">
          <div className="grid h-9 w-9 place-items-center rounded-full border border-[#37dfab] text-sm font-black text-white">AV</div>
          <div className="text-sm font-black tracking-[-0.02em] text-white">Auction<span className="text-[#36dca8]">Verse</span></div>
        </button>

        <nav className="hidden items-center gap-9 text-[12px] font-semibold text-[#d9e4ff] md:flex">
          <a href="#home" className="hover:text-white">Home</a>
          <a href="#how" className="hover:text-white">How it works</a>
          <a href="#why" className="hover:text-white">Why AuctionVerse?</a>
          <a href="#faq" className="hover:text-white">FAQ</a>
          <button type="button" onClick={onOpenAuthModal} className="bg-[#29d39c] px-5 py-3 font-black text-[#06253c] shadow-[0_0_25px_rgba(41,211,156,.18)]">Create League</button>
        </nav>

        <button type="button" onClick={onOpenAuthModal} className="bg-[#29d39c] px-4 py-2.5 text-[11px] font-black text-[#06253c] md:hidden">Create League</button>
      </div>
    </header>

    <section id="home" className="mx-auto max-w-[1512px] px-4 py-4 sm:px-6 lg:px-8">
      <div className="relative min-h-[540px] overflow-hidden rounded-[22px] border border-[#12396f] bg-[#0a1d3c] sm:min-h-[600px]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_35%_12%,rgba(255,255,255,.22),transparent_24%),radial-gradient(ellipse_at_50%_75%,rgba(14,76,55,.62),transparent_36%),linear-gradient(180deg,rgba(5,19,45,.2),rgba(2,16,39,.84))]" />
        <div className="absolute inset-x-[12%] top-[10%] h-[34%] rounded-[50%] border-t-[3px] border-white/20 blur-[1px]" />
        <div className="absolute inset-x-[4%] bottom-0 h-[34%] bg-[linear-gradient(180deg,rgba(14,66,42,.1),rgba(2,17,38,.85))]" />
        <div className="absolute right-[4%] bottom-[4%] h-[48%] w-[20%] rounded-t-[80px] bg-[radial-gradient(circle_at_40%_20%,rgba(255,255,255,.08),transparent_30%),linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.45))] opacity-80" />

        <div className="relative z-10 flex min-h-[540px] items-center justify-center px-5 text-center sm:min-h-[600px]">
          <div className="max-w-[720px] -translate-y-2">
            <div className="mb-5 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-[0.35em] text-[#22d6a0]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#22d6a0]" /><span className="h-1.5 w-1.5 rounded-full bg-[#22d6a0]" /><span className="h-1.5 w-1.5 rounded-full bg-[#22d6a0]" />
            </div>
            <h1 className="text-[34px] font-black leading-[1.05] tracking-[-0.03em] sm:text-[48px] lg:text-[58px]">
              Fantasy <span className="text-[#23d6a1]">Sports Auctions</span><br />With <span className="text-[#23d6a1]">Your Squad</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[650px] text-[13px] leading-6 text-[#a8b4ca] sm:text-[14px]">
              Create a live fantasy auction league with your friends, bid for real players, build your dream squad and compete on real match performances.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button type="button" onClick={onOpenAuthModal} className="inline-flex min-h-[46px] items-center justify-center gap-2 bg-[#27d39b] px-6 text-[12px] font-black text-[#04263d] shadow-[0_10px_35px_rgba(39,211,155,.18)]">Create Your League <ArrowRight className="h-4 w-4" /></button>
              <a href="#how" className="inline-flex min-h-[46px] items-center justify-center border border-[#2bcaa1] bg-[#082442]/70 px-6 text-[12px] font-black text-[#dffbf4]">See How It Works</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="why" className="border-y border-[#123467] bg-[#0a1f45]">
      <div className="mx-auto grid max-w-[1512px] grid-cols-1 items-center gap-4 px-6 py-5 text-center sm:grid-cols-[1fr_auto_1fr] sm:px-10 lg:px-16">
        <div className="flex items-center justify-center gap-3 text-[#dce7ff] sm:justify-start"><CircleDot className="h-5 w-5 text-[#22d6a0]"/><span className="text-[11px] font-black uppercase tracking-[0.06em]">Built for your tournament</span></div>
        <div className="rounded-lg bg-[#159ef4] px-5 py-2 text-[16px] font-black text-white shadow-[0_0_24px_rgba(21,158,244,.32)]">1512 Fill × 895 Hug</div>
        <div className="flex items-center justify-center gap-3 text-[#dce7ff] sm:justify-end"><Zap className="h-5 w-5 text-[#22d6a0]"/><span className="text-[11px] font-black uppercase tracking-[0.06em]">Fast live bidding setup</span></div>
      </div>
    </section>

    <section id="how" className="bg-[#061633] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="mx-auto max-w-[1150px] text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#214575] px-4 py-2 text-[10px] font-black uppercase tracking-[0.12em] text-[#4bc8be]"><Sparkles className="h-3.5 w-3.5"/> How it works</div>
        <h2 className="mt-6 text-[30px] font-black tracking-[-0.02em] sm:text-[40px]">From League to Leaderboard in 3 Steps</h2>
        <p className="mx-auto mt-4 max-w-[720px] text-[13px] leading-6 text-[#8795b2]">Create your league, auction players with your friends, then track every fantasy point as the real matches unfold.</p>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          <StepCard step="01" title="Create your League" copy="Set your league rules, invite friends and choose the tournament you want to play." />
          <StepCard step="02" title="Auction or Draft Your Squad" copy="Bid live against your friends and build a unique squad from one shared player pool." />
          <StepCard step="03" title="Track, Score & Compete" copy="Real performances turn into fantasy points and your league table updates as matches are played." />
        </div>
      </div>
    </section>

    <section className="border-t border-[#14305c] bg-[#061633] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="mx-auto max-w-[1150px] text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#214575] px-4 py-2 text-[10px] font-black uppercase tracking-[0.12em] text-[#4bc8be]"><Trophy className="h-3.5 w-3.5"/> Leaderboard</div>
        <h2 className="mt-6 text-[30px] font-black tracking-[-0.02em] sm:text-[40px]">From League to Leaderboard in 3 Steps</h2>
        <p className="mx-auto mt-4 max-w-[720px] text-[13px] leading-6 text-[#8795b2]">Follow your squad through the season and see every manager climb or fall as the points arrive.</p>
      </div>
    </section>

    <footer id="faq" className="border-t border-[#12305f] bg-[#041126] px-6 py-8 text-center text-[11px] text-[#6f82a5]">
      <div className="mx-auto flex max-w-[1512px] flex-col items-center justify-between gap-4 sm:flex-row">
        <span>© 2026 AuctionVerse</span>
        <div className="flex gap-5"><a href="/help/">Help</a><a href="/support/">Support</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></div>
      </div>
    </footer>
  </main>
);
