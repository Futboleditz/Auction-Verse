import React from 'react';
import { Trophy, Users, Home, Gavel, FileText, User } from 'lucide-react';

interface AppLayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  leagueName?: string;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children, activeTab, setActiveTab, leagueName }) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'auction', label: 'Auction Room', icon: Gavel },
    { id: 'draft', label: 'Draft Room', icon: Trophy },
    { id: 'standings', label: 'Standings', icon: FileText },
    { id: 'roster', label: 'My Squad', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-[#03122f] text-[#f5f8ff] flex">
      {/* Desktop Sidebar */}
      <aside className="w-64 bg-[#03122f] border-r border-[#17305e] hidden md:flex flex-col p-4">
        <div className="flex items-center gap-2 mb-8 px-2">
          <div className="w-8 h-8 rounded-none bg-amber-500 flex items-center justify-center">
            <Trophy className="text-[#06253c] w-5 h-5" />
          </div>
          <h1 className="text-sm font-black tracking-[-0.02em]">Auction Verse</h1>
        </div>

        {leagueName && (
          <div className="mb-6 px-2">
            <p className="text-[#a8b4ca] font-bold normal-case tracking-normal mb-1 text-[13px] leading-6">Active League</p>
            <p className="font-bold truncate text-[13px] leading-6">{leagueName}</p>
          </div>
        )}

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-none font-bold transition-all ${
                activeTab === item.id
                  ? 'bg-[#29d39c] text-[#06253c]'
                  : 'text-[#a8b4ca] hover:bg-[#071a3a] hover:text-[#f5f8ff]'
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        <header className="h-16 border-b border-[#17305e] bg-[#03122f]/50 backdrop-blur-sm flex items-center justify-between px-6">
          <h2 className="capitalize av-card-title">{activeTab.replace('-', ' ')}</h2>
          <div className="w-8 h-8 rounded-full bg-[#071a3a] flex items-center justify-center border border-[#17305e]">
            <User className="w-4 h-4" />
          </div>
        </header>
        <div className="p-6 overflow-y-auto">
          {children}
        </div>
      </main>

      {/* Mobile Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-[#03122f] border-t border-[#17305e] flex items-center justify-around px-4 z-50">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 ${
                activeTab === item.id ? 'text-amber-500' : 'text-[#8795b2]'
              }`}
            >
              <item.icon className="w-6 h-6" />
              <span className="text-[11px] font-bold">{item.label}</span>
            </button>
          ))}
      </nav>
    </div>
  );
};
