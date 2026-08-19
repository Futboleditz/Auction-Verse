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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 hidden md:flex flex-col p-4">
        <div className="flex items-center gap-2 mb-8 px-2">
          <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center">
            <Trophy className="text-slate-950 w-5 h-5" />
          </div>
          <h1 className="font-extrabold text-lg tracking-tight">Auction Verse</h1>
        </div>
        
        {leagueName && (
          <div className="mb-6 px-2">
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Active League</p>
            <p className="font-bold text-sm truncate">{leagueName}</p>
          </div>
        )}

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-bold transition-all ${
                activeTab === item.id 
                  ? 'bg-amber-500 text-slate-950' 
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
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
        <header className="h-16 border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm flex items-center justify-between px-6">
          <h2 className="font-bold text-lg capitalize">{activeTab.replace('-', ' ')}</h2>
          <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
            <User className="w-4 h-4" />
          </div>
        </header>
        <div className="p-6 overflow-y-auto">
          {children}
        </div>
      </main>

      {/* Mobile Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-slate-900 border-t border-slate-800 flex items-center justify-around px-4 z-50">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 ${
                activeTab === item.id ? 'text-amber-500' : 'text-slate-500'
              }`}
            >
              <item.icon className="w-6 h-6" />
              <span className="text-[10px] font-bold">{item.label}</span>
            </button>
          ))}
      </nav>
    </div>
  );
};
