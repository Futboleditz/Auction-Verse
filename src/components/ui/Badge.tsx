import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'outline' | 'success' | 'warning' | 'error';
  className?: string;
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants = {
    default: "border border-[#214575] bg-[#071a3a] text-[#a8b4ca]",
    outline: "border border-[#214575] text-[#a8b4ca]",
    success: "border border-[#29d39c]/30 bg-[#29d39c]/10 text-[#29d39c]",
    warning: "border border-amber-400/30 bg-amber-400/10 text-amber-300",
    error: "border border-rose-400/30 bg-rose-400/10 text-rose-300",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}
