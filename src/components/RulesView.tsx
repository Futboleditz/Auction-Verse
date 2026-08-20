import React from 'react';
import { BookOpen } from 'lucide-react';
import { League } from '../types';

interface RulesViewProps {
  activeLeague: League | null;
}

export const RulesView: React.FC<RulesViewProps> = ({ activeLeague }) => {
  return (
    <div className="space-y-5">
      <section className="border border-[var(--border)] bg-[var(--primary-bg)] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-[var(--border)] bg-[var(--main-surface)] text-[var(--accent)]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)]">Rules</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {activeLeague ? `${activeLeague.name} rules and league settings will appear here.` : 'League rules will appear here.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
