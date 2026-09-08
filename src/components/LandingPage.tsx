import React from 'react';

type LandingPageProps = {
  onOpenAuthModal: () => void;
};

const FIGMA_LOGO = 'https://www.figma.com/api/mcp/asset/de684868-f1c6-42bf-84b8-36f04d3f4a85.png';
const HERO_IMAGE = 'https://www.figma.com/api/mcp/asset/40ca31a5-72cd-4d56-b04b-61f6c33a36dd.png';
const SOCCER_ICON = 'https://www.figma.com/api/mcp/asset/b6733c64-543c-4be2-b07c-0050e959a9ff.svg';
const TROPHY_ICON = 'https://www.figma.com/api/mcp/asset/29583a27-fcec-4857-b47e-90329bc6d661.svg';
const CONTROLLER_ICON = 'https://www.figma.com/api/mcp/asset/1240432d-88b0-4303-bfe2-832aa56320d1.svg';
const BOLT_ICON = 'https://www.figma.com/api/mcp/asset/a8e6bc5f-4ffe-4f70-abf8-d625f61bce1e.svg';
const WAVES_IMAGE = 'https://www.figma.com/api/mcp/asset/ad3ba81c-6a27-4957-bf58-a6ad6cc7c190.svg';
const LIVE_IMAGE_1 = 'https://www.figma.com/api/mcp/asset/a3ca813c-b00a-491d-92a9-993a1fef0cb8.png';
const LIVE_IMAGE_2 = 'https://www.figma.com/api/mcp/asset/4cfdd676-f5c3-4aab-aaf6-f297195daa08.png';
const LIVE_IMAGE_3 = 'https://www.figma.com/api/mcp/asset/057d2cad-dd49-4f82-aded-05112760eb77.png';
const LIVE_LOGO_1 = 'https://www.figma.com/api/mcp/asset/0ed51d3f-aa58-4833-a0b9-92192682eaaf.png';
const LIVE_LOGO_2 = 'https://www.figma.com/api/mcp/asset/36de8e76-f268-420e-acc3-3afa7b57f671.png';
const LIVE_LOGO_3 = 'https://www.figma.com/api/mcp/asset/13639e5c-1cbc-4306-aa41-1369ec01a2e0.png';

const Arrow = () => <span aria-hidden className="text-[22px] leading-none">→</span>;

const SectionBadge = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#70D2AF] px-5 py-1.5 font-['Outfit'] text-[14px] font-medium leading-[1.8] text-[#70D2AF]">
    <span className="text-[14px]">◉</span>{children}
  </div>
);

const StepCard = ({ step, title, copy }: { step: string; title: string; copy: string }) => (
  <article className="flex min-h-[446px] flex-col rounded-[16px] border border-[#193066] bg-[linear-gradient(180deg,#06122F_0%,#091736_50%,#193066_100%)] p-6 shadow-[0_8px_6px_rgba(0,0,0,.15)]">
    <div className="flex items-center justify-between font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">
      <span>{step}</span><Arrow />
    </div>
    <div className="mt-8 text-center">
      <h3 className="font-['Outfit'] text-[24px] font-medium leading-[1.2] text-[#70D2AF]">{title}</h3>
      <p className="mt-6 font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">{copy}</p>
    </div>
    <div className="mt-auto h-[143px] rounded-[2px] bg-[#6B7CA4]" />
  </article>
);

const LiveCard = ({ image, logo }: { image: string; logo: string }) => (
  <article className="relative w-[512px] shrink-0 overflow-hidden rounded-[8px] border border-[#153FA3] bg-[#06122F] pb-4">
    <img src={image} alt="" className="h-[320px] w-full object-cover" />
    <div className="absolute left-[18px] top-[18px] flex items-center gap-2 rounded-full bg-[#06122F] px-4 py-2 shadow-[2px_5px_3.8px_rgba(0,0,0,.25)]">
      <span className="h-[15px] w-[15px] rounded-full bg-[#17B57C]" />
      <span className="font-['Quicksand'] text-[14px] font-medium text-white">Live Now</span>
    </div>
    <div className="flex items-center gap-6 px-4 pt-4">
      <img src={logo} alt="" className="h-[63px] w-[96px] object-cover" />
      <div className="min-w-0 flex-1">
        <h3 className="font-['Outfit'] text-[24px] font-bold text-[#F4F6FB]">La Liga</h3>
        <p className="mt-1 font-['Quicksand'] text-[16px] font-medium text-[#F4F6FB]">September 4, 2026</p>
      </div>
      <Arrow />
    </div>
  </article>
);

const WhyCard = ({ title }: { title: string }) => (
  <article className="flex min-h-[277px] flex-1 items-center rounded-[16px] border border-[#6B7CA4] bg-[linear-gradient(180deg,#06122F_0%,#091736_50%,#193066_100%)] p-6 text-center shadow-[0_8px_6px_rgba(0,0,0,.15)]">
    <div>
      <h3 className="font-['Outfit'] text-[24px] font-medium leading-[1.8] text-[#9DE1C8]">{title}</h3>
      <p className="mt-4 font-['Quicksand'] text-[14px] leading-[1.8] text-[#D6DEF0]">Set your budget, pick your tournament, and invite your friends with a single link. You're the commissioner — you set the rules.</p>
    </div>
  </article>
);

const faqs = [
  'Is AuctionVerse free to use?',
  'Do all my friends need to download an app?',
  'What sports/tournaments can I create a league for?',
  'How does live scoring work?',
  'Can I set custom rules for my league?',
];

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal }) => (
  <main className="min-h-screen bg-[#06122F] text-[#F4F6FB]">
    <header className="bg-[#06122F]">
      <div className="mx-auto flex h-[84px] max-w-[1512px] items-center justify-between px-5 sm:px-10">
        <button type="button" onClick={onOpenAuthModal} className="h-[52px] w-[197px] overflow-hidden text-left">
          <img src={FIGMA_LOGO} alt="AuctionVerse" className="h-full w-full object-cover" />
        </button>
        <nav className="hidden items-center gap-10 md:flex">
          <div className="flex items-center gap-10 font-['Outfit'] text-[16px] font-medium tracking-[1.6px] text-white">
            <a href="#home">Home</a>
            <a href="#how">How it works</a>
            <a href="#why">Why auctionverse</a>
            <a href="#faqs">FAQS</a>
          </div>
          <button type="button" onClick={onOpenAuthModal} className="rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#FAFAFA]">Sign-up Now</button>
        </nav>
        <button type="button" onClick={onOpenAuthModal} className="rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#0E6D4A_100%)] px-4 py-3 font-['Outfit'] text-[14px] font-medium text-white md:hidden">Sign-up</button>
      </div>
    </header>

    <section id="home" className="bg-[#06122F] px-4 py-10 sm:px-10">
      <div className="relative mx-auto flex min-h-[815px] max-w-[1432px] items-center justify-center overflow-hidden rounded-[24px] px-6 py-10 text-center">
        <img src={HERO_IMAGE} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(6,18,47,.4),rgba(6,18,47,.8))]" />
        <div className="relative z-10 flex max-w-[832px] flex-col items-center gap-10">
          <p className="font-['Quicksand'] text-[16px] font-bold uppercase leading-[1.02] tracking-[16.48px] text-[#17B57C]">Draft. Bid. Win.</p>
          <div>
            <h1 className="font-['Outfit'] text-[42px] font-semibold leading-normal sm:text-[64px]">
              Fantasy <span className="text-[#70D2AF]">Sports Auctions</span> With <span className="text-[#22B882]">Your Squad</span>
            </h1>
            <p className="mt-[26px] font-['Quicksand'] text-[16px] leading-[1.8] sm:text-[20px]">Create private leagues, run live player auctions or snake drafts, build your dream squad, and battle your friends for the top spot on the leaderboard — for every major tournament, all in real time.</p>
          </div>
          <div className="flex flex-col gap-6 sm:flex-row">
            <button type="button" onClick={onOpenAuthModal} className="flex items-center justify-center gap-3 rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#094832_100%)] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#FAFAFA]">Create Your League <Arrow /></button>
            <a href="#how" className="flex items-center justify-center rounded-[8px] border-2 border-[#17B57C] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#17B57C]">See How It Works</a>
          </div>
        </div>
      </div>
    </section>

    <section className="bg-[#06122F] px-4 py-5 sm:px-10">
      <div className="mx-auto grid max-w-[1432px] gap-8 rounded-[16px] bg-[#0A1A41] px-8 py-10 sm:grid-cols-2 lg:grid-cols-4 lg:px-20">
        {[[SOCCER_ICON,'Built for every','tournament'],[TROPHY_ICON,'Live boards,','updated instantly'],[CONTROLLER_ICON,'100+','Leagues Hosted'],[BOLT_ICON,'Real-time bidding,','Zero Lag']].map(([icon,a,b]) => (
          <div key={String(a)} className="flex flex-col items-center gap-5 text-center">
            <img src={String(icon)} alt="" className="h-12 w-12" />
            <p className="font-['Outfit'] text-[20px] font-medium leading-normal text-[#D6DEF0]">{a}<br />{b}</p>
          </div>
        ))}
      </div>
    </section>

    <section id="how" className="relative overflow-hidden bg-[#06122F] px-5 py-20 sm:px-10 lg:px-40">
      <img src={WAVES_IMAGE} alt="" className="pointer-events-none absolute -bottom-28 left-1/2 w-[2159px] max-w-none -translate-x-1/2 opacity-90" />
      <div className="relative mx-auto max-w-[1192px] text-center">
        <SectionBadge>How It Works</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">From League to Leaderboard in 3 Steps</h2>
        <p className="mx-auto mt-[26px] max-w-[832px] font-['Quicksand'] text-[16px] leading-[1.8]">Create private leagues, run live player auctions or snake drafts, build your dream squad, and battle your friends for the top spot on the leaderboard — for every major tournament, all in real time.</p>
        <div className="mt-[69px] grid gap-8 lg:grid-cols-3 lg:gap-20">
          <StepCard step="Step 1" title="Create your League" copy="Set your budget, pick your tournament, and invite your friends with a single link. You're the commissioner — you set the rules." />
          <StepCard step="Step 2" title="Auction or Draft Your Squad" copy="Go head-to-head in a live auction room and bid for your favorite players, or run a classic snake draft. Every pick happens in real time." />
          <StepCard step="Step 3" title="Track, Score, Compete" copy="Sit back as live scoring updates your squad's points automatically. Climb the leaderboard as real matches play out." />
        </div>
      </div>
    </section>

    <section className="bg-[#0A1A41] px-5 py-20 sm:px-10 lg:px-40">
      <div className="mx-auto max-w-[1192px] text-center">
        <SectionBadge>Live Auctions</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">From League to Leaderboard in 3 Steps</h2>
        <p className="mx-auto mt-[26px] max-w-[832px] font-['Quicksand'] text-[16px] leading-[1.8]">Create private leagues, run live player auctions or snake drafts, build your dream squad, and battle your friends for the top spot on the leaderboard — for every major tournament, all in real time.</p>
        <div className="mt-[69px] overflow-x-auto pb-3">
          <div className="flex min-w-max gap-6">
            <LiveCard image={LIVE_IMAGE_1} logo={LIVE_LOGO_1} />
            <LiveCard image={LIVE_IMAGE_2} logo={LIVE_LOGO_2} />
            <LiveCard image={LIVE_IMAGE_3} logo={LIVE_LOGO_3} />
          </div>
        </div>
        <button type="button" onClick={onOpenAuthModal} className="mt-[69px] flex min-h-[61px] w-full items-center justify-center gap-3 rounded-[8px] bg-[linear-gradient(90deg,#17B57C_0%,#094832_100%)] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#FAFAFA]">Create Your League <Arrow /></button>
      </div>
    </section>

    <section id="why" className="relative overflow-hidden bg-[#06122F] px-5 py-20 sm:px-10 lg:px-40">
      <img src={WAVES_IMAGE} alt="" className="pointer-events-none absolute bottom-0 left-1/2 w-[2159px] max-w-none -translate-x-1/2 opacity-70" />
      <div className="relative mx-auto max-w-[1192px] text-center">
        <SectionBadge>Why AuctionVerse</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">Why Fantasy Fans Choose AuctionVerse</h2>
        <p className="mx-auto mt-[26px] max-w-[832px] font-['Quicksand'] text-[16px] leading-[1.8]">Create private leagues, run live player auctions or snake drafts, build your dream squad, and battle your friends for the top spot on the leaderboard — for every major tournament, all in real time.</p>
        <div className="mt-[69px] grid gap-6 md:grid-cols-2 xl:grid-cols-4 xl:gap-10">
          <WhyCard title="Real auctions and strategy" />
          <WhyCard title="Built for live tournaments." />
          <WhyCard title="Zero Set-up friction" />
          <WhyCard title="Fair, transparent, and fast" />
        </div>
      </div>
    </section>

    <section id="faqs" className="bg-[#06122F] px-5 py-20 sm:px-10">
      <div className="mx-auto max-w-[1212px] text-center">
        <SectionBadge>FAQs</SectionBadge>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold sm:text-[40px]">Frequently Asked Questions</h2>
        <div className="mt-[69px] text-left">
          {faqs.map((q, i) => (
            <div key={q} className="flex min-h-[82px] items-center justify-between gap-5 rounded-[16px] px-6 py-4">
              <div className="flex items-center gap-8">
                <span className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full border border-[#D6DEF0] font-['Quicksand'] text-[16px] font-semibold text-[#D6DEF0]">{i + 1}</span>
                <span className="font-['Quicksand'] text-[16px] font-semibold text-[#D9D9D9] sm:text-[20px]">{q}</span>
              </div>
              <button type="button" className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-[#9DE1C8] text-[26px] text-[#06122F]" aria-label={`Open ${q}`}>+</button>
            </div>
          ))}
        </div>
        <a href="/help/" className="mt-[69px] inline-flex items-center gap-3 rounded-[8px] border-2 border-[#9DE1C8] px-5 py-4 font-['Outfit'] text-[20px] font-medium text-[#9DE1C8]">View more <Arrow /></a>
      </div>
    </section>

    <footer className="bg-[#0A1A41] px-5 py-20 sm:px-10">
      <div className="mx-auto grid max-w-[1278px] gap-12 md:grid-cols-3">
        {[0,1].map((n) => (
          <div key={n}>
            <div className="font-['Outfit'] text-[16px] font-medium tracking-[6.72px] text-[#6B7CA4]">QUICKLINKS</div>
            <div className="mt-10 flex flex-col gap-6 font-['Outfit'] text-[16px] font-medium tracking-[1.6px] text-white">
              <a href="#home">Home</a><a href="#how">How it works</a><a href="#why">Why auctionverse</a><a href="#faqs">FAQS</a>
            </div>
          </div>
        ))}
        <div className="grid grid-cols-3 gap-3 self-start">
          {[1,2,3,4,5].map((n) => <div key={n} className="h-[77px] w-[77px] rounded-full bg-[#6B7CA4]" />)}
        </div>
      </div>
      <div className="mx-auto mt-[69px] h-[52px] w-[197px]"><img src={FIGMA_LOGO} alt="AuctionVerse" className="h-full w-full object-cover" /></div>
    </footer>
  </main>
);
