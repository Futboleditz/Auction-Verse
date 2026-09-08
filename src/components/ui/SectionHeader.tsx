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
      <div className="flex items-center gap-3 mb-3">
        {icon && <div className="text-[#29d39c]">{icon}</div>}
        <h2 className="text-[#f5f8ff] av-card-title">
          {title}
        </h2>
      </div>
      {subtitle && (
        <p className="text-[#a8b4ca] text-[13px] leading-6">
          {subtitle}
        </p>
      )}
    </div>
  );
}
