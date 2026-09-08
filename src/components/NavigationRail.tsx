import React from 'react';
import { LayoutDashboard, Gavel, FileText, Users, Trophy, Settings, List, User } from 'lucide-react';

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}

const NavItem = ({ icon, label, active, onClick }: NavItemProps) => (
  <button
    onClick={onClick}
    className={`w-full p-3 flex flex-col items-center gap-1.5 transition-colors ${
      active ? 'text-[var(--accent)] border-r-2 border-[var(--accent)] bg-[var(--main-surface)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
    }`}
  >
    <div className="w-6 h-6">{icon}</div>
    <span className="text-[11px] font-bold normal-case tracking-normal">{label}</span>
  </button>
);

export const NavigationRail = ({ currentTab, onTabChange }: { currentTab: string, onTabChange: (tab: string) => void }) => {
  return (
    <nav className="fixed left-0 top-0 h-screen w-20 bg-[var(--primary-bg)] border-r border-[var(--border)] flex flex-col items-center py-6 gap-2">
      <div className="mb-8 font-bold text-xs text-[var(--accent)]">AV</div>
      <NavItem icon={<LayoutDashboard />} label="Home" active={currentTab === 'dashboard'} onClick={() => onTabChange('dashboard')} />
      <NavItem icon={<Gavel />} label="Auction" active={currentTab === 'auction'} onClick={() => onTabChange('auction')} />
      <NavItem icon={<FileText />} label="Draft" active={currentTab === 'draft'} onClick={() => onTabChange('draft')} />
      <NavItem icon={<Users />} label="Squad" active={currentTab === 'roster'} onClick={() => onTabChange('roster')} />
      <NavItem icon={<Trophy />} label="Standings" active={currentTab === 'fantasy'} onClick={() => onTabChange('fantasy')} />
      <NavItem icon={<User />} label="Profile" active={currentTab === 'profile'} onClick={() => onTabChange('profile')} />
      <div className="mt-auto">
        <NavItem icon={<Settings />} label="Settings" active={currentTab === 'settings'} onClick={() => onTabChange('settings')} />
      </div>
    </nav>
  );
};
