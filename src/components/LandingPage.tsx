import React from 'react';
import { Trophy, Users, Gavel, Gamepad2 } from 'lucide-react';
import TestimonialsSection from './TestimonialsSection';

type LandingPageProps = {
  onOpenAuthModal: () => void;
  isSignedIn?: boolean;
  authReady?: boolean;
};

// Keep permanent brand assets on our own origin; Figma export URLs can expire.
const Logo = () => (
  <span className="inline-flex items-center gap-2 font-['Outfit'] text-[22px] font-semibold text-[#F4F6FB]">
    <img src="/favicon.svg" alt="" width="40" height="40" />
    <span>Auction<span className="text-[#17B57C]">Verse</span></span>
  </span>
);

const Arrow = () => <span aria-hidden className="text-[22px] leading-none">→</span>;

const SectionBadge = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#70D2AF] px-5 py-1.5 font-['Outfit'] text-[14px] font-medium leading-[1.8] text-[#70D2AF]">
    <span className="text-[14px]">◉</span>{children}
  </div>
);

const StepCard = ({ step, title, copy, image, imageAlt }: { step: string; title: string; copy: string; image: string; imageAlt: string }) => (
  <article className="flex min-h-[446px] flex-col rounded-[16px] border border-[#193066] bg-[linear-gradient(180deg,#06122F_0%,#091736_50%,#193066_100%)] p-6 shadow-[0_8px_6px_rgba(0,0,0,.15)]">
    <div className="flex items-center justify-between font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">
      <span>{step}</span><Arrow />
    </div>
    <div className="mt-8 text-center">
      <h3 className="font-['Outfit'] text-[24px] font-medium leading-[1.2] text-[#70D2AF]">{title}</h3>
      <p className="mt-6 font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">{copy}</p>
    </div>
    <figure className="mt-auto pt-8">
      <img src={image} alt={imageAlt} width="480" height="280" loading="lazy" decoding="async" className="h-auto w-full rounded-lg border border-[#334F90]" />
      <figcaption className="mt-2 text-xs text-[#D6DEF0]">Illustrative example</figcaption>
    </figure>
  </article>
);

const WhyCard = ({ title, copy }: { title: string; copy: string }) => (
  <article className="flex min-h-[277px] flex-1 items-center rounded-[16px] border border-[#6B7CA4] bg-[linear-gradient(180deg,#06122F_0%,#091736_50%,#193066_100%)] p-6 text-center shadow-[0_8px_6px_rgba(0,0,0,.15)]">
    <div>
      <h3 className="font-['Outfit'] text-[24px] font-medium leading-[1.8] text-[#9DE1C8]">{title}</h3>
      <p className="mt-4 font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">{copy}</p>
    </div>
  </article>
);

const CompetitionCard = ({ href, shortName, title, copy }: { href: string; shortName: string; title: string; copy: string }) => (
  <a href={href} className="group flex min-h-[230px] flex-col justify-between rounded-[16px] border border-[#193066] bg-[linear-gradient(180deg,#0A1A41_0%,#091736_100%)] p-6 text-left shadow-[0_8px_6px_rgba(0,0,0,.12)] hover:border-[#70D2AF] hover:text-[#F4F6FB]">
    <div>
      <span className="inline-flex rounded-full border border-[#334F90] px-3 py-1 font-['Outfit'] text-[13px] font-semibold tracking-[.12em] text-[#70D2AF]">{shortName}</span>
      <h3 className="mt-5 font-['Outfit'] text-[26px] font-semibold text-[#F4F6FB]">{title}</h3>
      <p className="mt-3 font-['Quicksand'] text-[15px] leading-[1.8] text-[#D6DEF0]">{copy}</p>
    </div>
    <span className="mt-6 inline-flex items-center gap-2 font-['Outfit'] text-[15px] font-medium text-[#9DE1C8]">View competition <Arrow /></span>
  </a>
);

const faqs = [
  { question: 'Is AuctionVerse free to use?', answer: 'Ordinary league participation has no entry fee. You can create or join a private league and compete with your friends. Any optional paid features will show their price and what is included before purchase.' },
  { question: 'Do all my friends need to download an app?', answer: 'No. AuctionVerse works in a web browser on your phone, tablet or computer. Your friends can open the website, sign in and join using the invite code shared by the commissioner.' },
  { question: 'What sports/tournaments can I create a league for?', answer: 'AuctionVerse supports Football, Cricket, BGMI and Free Fire. For football, the publicly supported competitions currently include the English Premier League (EPL), La Liga and the UEFA Champions League (UCL). The tournaments available for your chosen sport are shown during league creation.' },
  { question: 'How does live scoring work?', answer: 'Fantasy points are calculated from match statistics using your league’s scoring rules. Standings update when the relevant match data is synced. Updates can be delayed, and points may change if a data provider corrects its statistics. Check your league’s Rules page for the scoring breakdown.' },
  { question: 'Can I set custom rules for my league?', answer: 'Yes. Commissioners can configure the options offered during league setup and in Commissioner Settings, such as budget, squad size and auction or draft format. Available settings depend on the sport and league stage; some options are locked once play has started.' },
];

const OpeningPreview = () => {
  const [step, setStep] = React.useState(0);
  const price = [10, 20, 25][step];
  return (
    <section aria-label="Practice bid" className="relative isolate overflow-hidden rounded-2xl border border-[#356082] bg-[#0a1c36] text-left shadow-[0_25px_75px_rgba(0,0,0,.35)]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full border border-[#7ef3bc]/35 bg-[#286b68]/40 shadow-[0_0_90px_#17b57c55]" />
      <div className="relative p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-extrabold uppercase tracking-[.18em] text-[#95ebbe]">Practice lot</span>
          <span className="rounded-full border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/85">No sign-in</span>
        </div>
        <div className="mt-5 flex items-end justify-between gap-4 sm:mt-9">
          <div>
            <p className="text-[clamp(1.9rem,5vw,3.1rem)] font-black leading-none tracking-[-.06em] text-white">Rafa Costa</p>
            <p className="mt-2 text-sm text-[#b3c8dd]">Striker · Fictional player</p>
          </div>
          <div aria-hidden="true" className="font-['Outfit'] text-[clamp(3rem,9vw,6rem)] font-black leading-[.79] tracking-[-.1em] text-[#90efbb]/65">09</div>
        </div>
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/15 pt-4">
          <div><div className="text-xs text-[#b3c8dd]">Current bid</div><strong className="text-2xl tabular-nums text-white">{price} <span className="text-sm font-semibold text-[#b3c8dd]">cr</span></strong></div>
          <div className="text-right text-sm font-semibold text-[#95ebbe]" role="status">{step === 0 ? 'Opening price' : step === 1 ? 'Northside outbid you' : 'Sold to you'}</div>
        </div>
        <button type="button" onClick={() => setStep((value) => (value + 1) % 3)} className="mt-4 min-h-12 w-full rounded-lg bg-[#a1f3b9] px-4 py-3 text-sm font-extrabold text-[#0b251b] transition hover:bg-[#c1ffd1] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          {step === 0 ? 'Try a bid · 15 cr' : step === 1 ? 'Bid again · 25 cr' : 'Replay practice bid'}
        </button>
        <p className="mt-3 text-center text-xs text-[#a9bfd5]">Simulated bids. No real league or money involved.</p>
      </div>
    </section>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal, isSignedIn = false, authReady = true }) => (
  <main className="min-h-screen bg-[#06122F] text-[#F4F6FB] [&_a]:transition-colors [&_a:hover]:text-[#9DE1C8] [&_button]:transition-colors [&_button:hover]:brightness-110">
    <header className="bg-[#06122F]">
      <div className="mx-auto flex h-[84px] max-w-[1512px] items-center justify-between px-5 sm:px-10">
        <button type="button" onClick={onOpenAuthModal} disabled={!authReady} className="shrink-0 py-2 text-left" aria-label="AuctionVerse">
          <Logo />
        </button>
        <nav aria-label="Main navigation" className="hidden items-center gap-6 xl:flex">
          <div className="flex items-center gap-6 font-['Outfit'] text-[16px] font-medium tracking-[1.6px] text-white">
            <a href="#home">Home</a>
            <a href="#competitions">Competitions</a>
            <a href="#how">How it works</a>
            <a href="#why">Why auctionverse</a>
            <a href="#faqs">FAQS</a>
          </div>
          <button type="button" onClick={onOpenAuthModal} disabled={!authReady} className="rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#FAFAFA]">{!authReady ? 'Checking session…' : isSignedIn ? 'Go to Dashboard' : 'Sign in'}</button>
        </nav>
        <button type="button" onClick={onOpenAuthModal} disabled={!authReady} className="rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-4 py-3 font-['Outfit'] text-[14px] font-medium text-white xl:hidden">{!authReady ? 'Loading…' : isSignedIn ? 'Dashboard' : 'Sign in'}</button>
      </div>
      <nav aria-label="Section navigation" className="grid grid-cols-4 gap-2 border-t border-[#193066] px-2 py-2 text-center font-['Outfit'] text-[12px] sm:text-sm xl:hidden">
        <a href="#competitions" className="rounded-lg px-1 py-3">Competitions</a>
        <a href="#how" className="rounded-lg px-1 py-3">How it works</a>
        <a href="#why" className="rounded-lg px-1 py-3">Why us</a>
        <a href="#faqs" className="rounded-lg px-1 py-3">FAQs</a>
      </nav>
    </header>

    <section id="home" className="relative isolate overflow-hidden bg-[#06122F] px-4 pb-7 pt-8 sm:px-10 sm:py-16">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_86%_22%,#144650_0%,#0C1C3B_41%,#06122F_75%)]" />
      <div className="mx-auto grid max-w-[1170px] items-center gap-6 md:grid-cols-[1.12fr_1fr] md:gap-11">
        <div className="text-left">
          <p className="font-['Outfit'] text-xs font-bold uppercase tracking-[.21em] text-[#95ebbe] sm:text-sm">Fantasy sports with your friends</p>
          <h1 className="mt-3 font-['Outfit'] text-[clamp(2.45rem,7.5vw,6rem)] font-black leading-[.91] tracking-[-.055em] text-[#f6f9ff]">
            Build the squad <span className="block text-[#9cf2bb]">they couldn’t afford.</span>
          </h1>
          <p className="mt-4 max-w-[40ch] font-['Quicksand'] text-base font-medium leading-6 text-[#cfdded] sm:mt-6 sm:text-lg sm:leading-7">Bid against your friends, steal the picks they wanted, and see whose squad wins the season.</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 sm:mt-7">
            <button type="button" onClick={onOpenAuthModal} disabled={!authReady} className="min-h-11 rounded-lg border border-[#95ebbe]/55 px-4 py-2.5 font-['Outfit'] text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-60">
              {!authReady ? 'Checking session…' : isSignedIn ? 'Open dashboard' : 'Sign in to start or join'}
            </button>
            <a href="#how" className="py-2 text-sm font-semibold text-[#b9d1e6] underline underline-offset-4 hover:text-white">How it works</a>
          </div>
        </div>
        <OpeningPreview />
      </div>
    </section>

    <section className="bg-[#06122F] px-4 py-5 sm:px-10">
      <div className="mx-auto grid max-w-[1432px] gap-8 rounded-[16px] bg-[#0A1A41] px-8 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:px-20">
        {[{ Icon: Gamepad2, a: 'Football, Cricket', b: 'BGMI & Free Fire' }, { Icon: Trophy, a: 'Squad points', b: '& league standings' }, { Icon: Users, a: 'Private leagues', b: 'with your friends' }, { Icon: Gavel, a: 'Live auctions', b: '& snake drafts' }].map(({ Icon, a, b }) => (
          <div key={String(a)} className="flex flex-col items-center gap-5 text-center">
            <Icon aria-hidden="true" className="h-12 w-12 text-[#70D2AF]" strokeWidth={1.5} />
            <p className="font-['Outfit'] text-[20px] font-medium leading-normal text-[#D6DEF0]">{a}<br />{b}</p>
          </div>
        ))}
      </div>
    </section>

    <section id="competitions" className="bg-[#06122F] px-5 py-20 sm:px-10 xl:px-20">
      <div className="mx-auto max-w-[1192px] text-center">
        <SectionBadge>Football Competitions</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">Play AuctionVerse Across Major Football Competitions</h2>
        <p className="mx-auto mt-[26px] max-w-[860px] font-['Quicksand'] text-[16px] leading-[1.8] text-[#D6DEF0]">AuctionVerse publicly supports fantasy auction and draft leagues for the English Premier League, La Liga and the UEFA Champions League. Choose a competition, create a private league and build your squad with friends.</p>
        <div className="mt-[55px] grid gap-6 md:grid-cols-3">
          <CompetitionCard href="/football/premier-league/" shortName="EPL" title="English Premier League" copy="Create a private Premier League fantasy auction or draft league and compete with your friends across the season." />
          <CompetitionCard href="/football/la-liga/" shortName="LA LIGA" title="La Liga" copy="Run a La Liga fantasy league with player auctions or drafts, squads, scoring and league standings." />
          <CompetitionCard href="/football/champions-league/" shortName="UCL" title="UEFA Champions League" copy="Build a Champions League fantasy squad with your friends and follow the competition through your private league." />
        </div>
        <a href="/football/" className="mt-10 inline-flex items-center gap-3 rounded-[8px] border-2 border-[#70D2AF] px-5 py-4 font-['Outfit'] text-[18px] font-medium text-[#70D2AF]">Explore football competitions <Arrow /></a>
      </div>
    </section>

    <section id="how" className="relative overflow-hidden bg-[#06122F] px-5 py-20 sm:px-10 xl:px-20">
      <div className="relative mx-auto max-w-[1192px] text-center">
        <SectionBadge>How It Works</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">From League to Leaderboard in 3 Steps</h2>
        <p className="mx-auto mt-[26px] max-w-[832px] font-['Quicksand'] text-[16px] leading-[1.8]">Pick a tournament, bring your friends, and build your squad together. Here’s how your first league takes shape.</p>
        <div className="mt-[69px] grid gap-8 lg:grid-cols-3 lg:gap-8">
          <StepCard image="/landing/create-league.svg" imageAlt="Example league setup with a tournament, budget and invite code" step="Step 1" title="Create your League" copy="Set your budget, pick your tournament, and share your invite code with friends. You're the commissioner — you set the rules." />
          <StepCard image="/landing/auction.svg" imageAlt="Example auction with a player, current bid and squad budget" step="Step 2" title="Auction or Draft Your Squad" copy="Go head-to-head in a live auction room and bid for your favorite players, or run a classic snake draft. Every pick happens in real time." />
          <StepCard image="/landing/standings.svg" imageAlt="Example standings showing three teams ranked by fantasy points" step="Step 3" title="Track, Score, Compete" copy="Follow your squad’s fantasy points and league standings as match data updates. Check the scoring rules and compete for the top spot." />
        </div>
      </div>
    </section>

    <section id="why" className="relative overflow-hidden bg-[#06122F] px-5 py-20 sm:px-10 xl:px-20">
      <div className="relative mx-auto max-w-[1192px] text-center">
        <SectionBadge>Why AuctionVerse</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">Why Fantasy Fans Choose AuctionVerse</h2>
        <p className="mx-auto mt-[26px] max-w-[832px] font-['Quicksand'] text-[16px] leading-[1.8]">From the first bid to the final standings, keep the decisions, competition and conversations in your own league.</p>
        <div className="mt-[69px] grid gap-6 md:grid-cols-2 xl:grid-cols-4 xl:gap-10">
          <WhyCard title="Real auctions and strategy" copy="Spend your budget where it matters. Bid against your friends for players, or take turns building a squad in a snake draft." />
          <WhyCard title="Follow every match" copy="Keep your squad, fantasy points and league standings together as tournament results come in." />
          <WhyCard title="Your friends, your league" copy="Create a private league and share the invite code. Everyone can join from their browser, with no app download required." />
          <WhyCard title="Know the rules" copy="Review your league’s scoring and squad requirements before you play. Commissioners configure the available settings for their group." />
        </div>
      </div>
    </section>

    <TestimonialsSection />

    <section id="faqs" className="bg-[#06122F] px-5 py-20 sm:px-10">
      <div className="mx-auto max-w-[1212px] text-center">
        <SectionBadge>FAQs</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">Frequently Asked Questions</h2>
        <p className="mt-3 font-['Quicksand'] text-[13px] text-[#6B7CA4]">Last updated: September 2026</p>
        <div className="mt-[69px] text-left">
          {faqs.map(({ question, answer }, i) => (
            <details key={question} className="group border-b border-[#193066] open:bg-[#0A1A41]">
              <summary className="flex min-h-[82px] cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-4 hover:text-[#9DE1C8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#70D2AF] sm:gap-6 sm:px-6 [&::-webkit-details-marker]:hidden">
                <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 place-items-center rounded-full border border-[#6B7CA4] text-[#D6DEF0] sm:grid">{i + 1}</span>
                <span className="flex-1 font-['Quicksand'] text-[16px] font-semibold sm:text-[20px]">{question}</span>
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#9DE1C8] text-[26px] text-[#06122F]">
                  <span className="group-open:hidden">+</span><span className="hidden group-open:inline">−</span>
                </span>
              </summary>
              <p className="px-3 pb-6 font-['Quicksand'] text-[16px] leading-[1.8] text-[#D6DEF0] sm:pl-[88px] sm:pr-20">{answer}</p>
            </details>
          ))}
        </div>
        <a href="/help/" className="mt-[69px] inline-flex items-center gap-3 rounded-[8px] border-2 border-[#9DE1C8] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#9DE1C8]">View more <Arrow /></a>
      </div>
    </section>

    <footer className="bg-[#0A1A41] px-5 py-20 sm:px-10">
      <div className="mx-auto grid max-w-[1278px] gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <a href="#home" aria-label="AuctionVerse home"><Logo /></a>
          <p className="mt-5 max-w-sm font-['Quicksand'] text-[16px] leading-[1.8] text-[#D6DEF0]">Your friends. Your squad. Your league. Bring the competition together on AuctionVerse.</p>
        </div>
        <nav aria-label="Quick links">
          <h2 className="font-['Outfit'] text-[16px] font-medium tracking-[.15em] text-[#9DE1C8]">Quick links</h2>
          <div className="mt-4 flex flex-col items-start gap-1 font-['Outfit'] text-[16px]">
            <a className="py-2" href="#home">Home</a><a className="py-2" href="#competitions">Football competitions</a><a className="py-2" href="#how">How it works</a><a className="py-2" href="#why">Why AuctionVerse</a><a className="py-2" href="#faqs">FAQs</a>
          </div>
        </nav>
        <nav aria-label="Help and policies">
          <h2 className="font-['Outfit'] text-[16px] font-medium tracking-[.15em] text-[#9DE1C8]">Help &amp; information</h2>
          <div className="mt-4 flex flex-col items-start gap-1 font-['Outfit'] text-[16px]">
            <a className="py-2" href="/football/">Supported football</a><a className="py-2" href="/help/">Help center</a><a className="py-2" href="/support/">Contact support</a><a className="py-2" href="/privacy/">Privacy policy</a><a className="py-2" href="/terms/">Terms of service</a>
          </div>
        </nav>
      </div>
      <p className="mx-auto mt-10 max-w-[1278px] border-t border-[#193066] pt-6 text-sm text-[#D6DEF0]">© {new Date().getFullYear()} AuctionVerse</p>
    </footer>
  </main>
);
