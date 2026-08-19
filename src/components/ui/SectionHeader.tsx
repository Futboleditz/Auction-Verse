import React from 'react';
import { cn } from '../../lib/utils';

interface SectionHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function SectionHeader({ title, subtitle, icon, className, ...props }: SectionHeaderProps) {
  return (
    <div className={cn("mb-6", className)} {...props}>
      <div className="flex items-center gap-2 mb-1">
        {icon && <div className="text-amber-400">{icon}</div>}
        <h2 className="text-lg font-extrabold text-slate-100 tracking-tight">
          {title}
        </h2>
      </div>
      {subtitle && (
        <p className="text-sm text-slate-400">
          {subtitle}
        </p>
      )}
    </div>
  );
}
