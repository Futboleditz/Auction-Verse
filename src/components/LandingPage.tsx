import React from 'react';
import { Gavel, ShieldCheck, Trophy, Users } from 'lucide-react';

type LandingPageProps = {
  onOpenAuthModal: () => void;
};

const Lime = '#B7FF1A';

const Feature = ({ icon: Icon, line1, line2 }: { icon: React.ElementType; line1: string; line2: string }) => (
  <div className="flex min-w-[118px] flex-col items-start gap-2">
    <Icon className="h-7 w-7" style={{ color: Lime }} strokeWidth={2.2} />
    <div className="text-[11px] font-black uppercase leading-[1.05] tracking-[0.08em] text-white sm:text-[12px]">
      <div>{line1}</div>
      <div>{line2}</div>
    </div>
  </div>
);

const PhoneAuction = () => (
  <div className="absolute right-[7%] top-[15%] z-20 hidden h-[68%] w-[23%] min-w-[250px] max-w-[330px] rotate-[1.5deg] overflow-hidden rounded-[30px] border border-white/15 bg-[#0a0d0b] shadow-[0_28px_80px_rgba(0,0,0,.75)] lg:block">
    <div className="flex h-full flex-col bg-[linear-gradient(180deg,#0e120e_0%,#080a08_100%)] px-5 py-5">
      <div className="flex items-center justify-between">
        <div className="text-sm font-black tracking-[-0.04em] text-white">AV</div>
        <div className="space-y-1"><span className="block h-[1px] w-5 bg-white/75"/><span className="block h-[1px] w-5 bg-white/75"/><span className="block h-[1px] w-5 bg-white/75"/></div>
      </div>
      <div className="mt-7 text-[24px] font-black uppercase leading-none" style={{ color: Lime }}>Live Auction</div>
      <div className="mt-6 grid grid-cols-2 gap-3 border-b border-white/10 pb-5">
        <div><div className="text-[9px] uppercase tracking-[0.16em] text-white/40">Budget</div><div className="mt-1 text-[15px] font-black text-white">£100M</div></div>
        <div><div className="text-[9px] uppercase tracking-[0.16em] text-white/40">Team Wallet</div><div className="mt-1 text-[15px] font-black" style={{ color: Lime }}>£47M</div></div>
      </div>
      <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-4">
        <div><div className="text-[9px] uppercase tracking-[0.16em] text-white/40">Current Bid</div><div className="mt-1 font-mono text-[34px] font-black leading-none" style={{ color: Lime }}>£32M</div></div>
        <div className="text-right"><div className="font-mono text-[17px] font-black text-white">00:18</div><div className="mt-1 text-[8px] uppercase tracking-[0.15em] text-white/35">Time Left</div></div>
      </div>
      <div className="mt-6 text-[10px] font-black uppercase tracking-[0.14em] text-white">Top Bidders</div>
      <div className="mt-3 space-y-2 text-[11px]">
        {[
          ['Team Alpha', '£32M'],
          ['FC Legends', '£30M'],
          ['Game Changers', '£28M'],
          ['Pitch Kings', '£26M'],
        ].map(([team, bid], i) => (
          <div key={team} className="flex items-center justify-between px-3 py-2.5" style={i === 0 ? { backgroundColor: Lime, color: '#050605' } : { backgroundColor: 'rgba(255,255,255,.035)', color: 'rgba(255,255,255,.72)' }}>
            <span className="font-bold">{team}</span><span className="font-mono font-black">{bid}</span>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const PlayerCard = () => (
  <div className="absolute bottom-[12%] right-[1.5%] z-30 hidden w-[18%] min-w-[200px] max-w-[255px] rotate-[4deg] border-2 bg-[#0a0c09] p-4 shadow-[0_0_42px_rgba(183,255,26,.18)] xl:block" style={{ borderColor: Lime }}>
    <div className="flex items-start justify-between"><div><div className="text-[30px] font-black leading-none text-white">91</div><div className="mt-1 text-[11px] font-black" style={{ color: Lime }}>MID</div></div><div className="h-5 w-5 border border-white/20"/></div>
    <div className="mt-5 h-[150px] bg-[radial-gradient(circle_at_50%_30%,rgba(183,255,26,.28),transparent_46%),linear-gradient(135deg,#161c12,#080a08)]"><div className="flex h-full items-end justify-center overflow-hidden"><div className="h-[130px] w-[94px] rounded-t-[45px] bg-[linear-gradient(180deg,rgba(183,255,26,.26),#080808_60%)] shadow-[0_0_35px_rgba(183,255,26,.18)]"/></div></div>
    <div className="mt-4 text-[10px] font-black uppercase tracking-[0.1em]" style={{ color: Lime }}>Elite Playmaker</div>
    <div className="mt-3 grid grid-cols-3 gap-y-2 text-center text-[9px] font-black text-white/80"><span>82 PAC</span><span>85 SHO</span><span>92 PAS</span><span>90 DRI</span><span>65 DEF</span><span>78 PHY</span></div>
  </div>
);

const GavelArt = () => (
  <div className="absolute bottom-[11%] right-[31%] z-40 hidden h-[45%] w-[28%] min-w-[320px] lg:block">
    <div className="absolute bottom-[1%] left-[16%] h-[74px] w-[240px] rounded-[50%] border border-white/10 bg-[#0c0f0c] shadow-[0_0_35px_rgba(183,255,26,.28)]"><div className="absolute inset-x-4 top-[8px] h-[12px] rounded-[50%]" style={{ backgroundColor: Lime, opacity: .7 }}/><div className="absolute inset-x-0 bottom-[8px] text-center text-[11px] font-black uppercase tracking-[0.2em]" style={{ color: Lime }}>Auction Verse</div></div>
    <div className="absolute bottom-[24%] left-[34%] h-[210px] w-[34px] origin-bottom -rotate-[42deg] rounded-full bg-[linear-gradient(90deg,#111,#2b2f2b_42%,#090909)] shadow-[0_14px_30px_rgba(0,0,0,.6)]"/>
    <div className="absolute left-[3%] top-[14%] h-[88px] w-[230px] -rotate-[42deg] rounded-[24px] bg-[linear-gradient(180deg,#292d29,#0b0d0b_60%,#050605)] shadow-[0_28px_55px_rgba(0,0,0,.65)]"><div className="absolute left-[96px] top-0 h-full w-[34px]" style={{ backgroundColor: Lime, boxShadow: '0 0 30px rgba(183,255,26,.5)' }}/><div className="absolute -left-3 top-[12px] h-[64px] w-[28px] rounded-full bg-[#090b09]"/><div className="absolute -right-3 top-[12px] h-[64px] w-[28px] rounded-full bg-[#090b09]"/></div>
  </div>
);

const SportsBalls = () => (
  <div className="absolute bottom-[2%] right-[2%] z-50 hidden h-[170px] w-[360px] xl:block">
    <div className="absolute bottom-0 left-[70px] h-[116px] w-[116px] rounded-full border-[7px] border-white/80 bg-[radial-gradient(circle_at_35%_30%,#ffffff,#9ea49c_45%,#111_46%,#111_58%,#dedede_59%)] shadow-[0_20px_40px_rgba(0,0,0,.65)]"/>
    <div className="absolute bottom-[14px] left-[185px] h-[70px] w-[70px] rounded-full bg-[radial-gradient(circle_at_35%_30%,#d3553f,#8b1d13_55%,#3a0c08)] shadow-[0_16px_28px_rgba(0,0,0,.55)]"/>
    <div className="absolute bottom-[2px] right-0 h-[126px] w-[126px] rounded-full bg-[radial-gradient(circle_at_30%_25%,#be7740,#6d3219_62%,#24120b)] shadow-[0_18px_32px_rgba(0,0,0,.58)] before:absolute before:left-1/2 before:top-0 before:h-full before:w-[2px] before:-translate-x-1/2 before:rotate-[22deg] before:bg-black/50"/>
  </div>
);

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenAuthModal }) => (
  <main className="relative min-h-screen overflow-hidden bg-[#050705] text-white" onDoubleClick={onOpenAuthModal}>
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_36%,rgba(183,255,26,.13),transparent_30%),radial-gradient(circle_at_68%_68%,rgba(183,255,26,.08),transparent_34%),linear-gradient(180deg,#070907_0%,#030403_100%)]"/>
    <div className="absolute inset-0 opacity-20 [background-image:radial-gradient(circle_at_50%_15%,rgba(255,255,255,.42)_0,rgba(255,255,255,0)_34%),linear-gradient(115deg,transparent_42%,rgba(183,255,26,.08)_48%,transparent_55%)]"/>
    <div className="absolute inset-x-0 bottom-0 h-[34%] bg-[linear-gradient(180deg,transparent,rgba(0,0,0,.82))]"/>

    <div className="relative z-10 mx-auto min-h-screen max-w-[1600px] px-6 pb-8 pt-8 sm:px-10 lg:px-14 xl:px-20">
      <button type="button" onClick={onOpenAuthModal} className="group flex items-center gap-4 text-left" aria-label="Enter AuctionVerse">
        <div className="text-[42px] font-black leading-none tracking-[-0.08em] text-white transition group-hover:opacity-90 sm:text-[52px]">AV</div>
        <div className="leading-none"><div className="text-[22px] font-black uppercase tracking-[0.08em] text-white sm:text-[27px]">Auction</div><div className="mt-1 text-[12px] font-black uppercase tracking-[0.28em] text-white/90 sm:text-[14px]">Verse</div></div>
      </button>

      <section className="relative z-20 mt-[7vh] max-w-[690px] lg:mt-[8vh]">
        <h1 className="text-[42px] font-black uppercase leading-[0.92] tracking-[-0.045em] sm:text-[58px] lg:text-[68px] xl:text-[76px]"><span className="block text-white">Fantasy Sports.</span><span className="mt-1 block" style={{ color: Lime }}>Reinvented.</span></h1>
        <div className="mt-7 max-w-[520px] text-[18px] font-bold leading-[1.35] sm:text-[22px]"><span style={{ color: Lime }}>Bid. Build. Compete.</span><div className="mt-1 text-white/92">The ultimate auction fantasy<br className="hidden sm:block"/> experience with friends.</div></div>

        <div className="mt-[8vh] grid max-w-[620px] grid-cols-2 gap-x-7 gap-y-7 sm:grid-cols-4 sm:gap-x-8">
          <Feature icon={Users} line1="Create Your" line2="League"/>
          <Feature icon={Gavel} line1="Auction" line2="Players"/>
          <Feature icon={ShieldCheck} line1="Build Your" line2="Squad"/>
          <Feature icon={Trophy} line1="Compete &" line2="Win"/>
        </div>
      </section>

      <PhoneAuction/><PlayerCard/><GavelArt/><SportsBalls/>

      <div className="absolute bottom-[4%] left-[4%] h-[10px] w-[34%] -rotate-[2deg] opacity-80" style={{ backgroundColor: Lime, clipPath: 'polygon(0 35%, 100% 0, 94% 70%, 4% 100%)' }}/>
      <div className="absolute bottom-[5%] right-[4%] z-[60] hidden -rotate-[2deg] px-5 py-3 text-[13px] font-black uppercase leading-tight tracking-[0.02em] text-black xl:block" style={{ backgroundColor: Lime, clipPath: 'polygon(3% 0,100% 7%,96% 100%,0 86%)' }}><div>One Budget. Real Auctions.</div><div className="text-[15px]">No Duplicate Players.</div></div>

      <button type="button" onClick={onOpenAuthModal} className="absolute bottom-6 right-6 z-[70] border border-[#B7FF1A]/60 bg-black/65 px-4 py-2 text-[10px] font-black uppercase tracking-[0.12em] text-[#B7FF1A] backdrop-blur-sm lg:hidden">Enter AuctionVerse</button>
    </div>
  </main>
);
