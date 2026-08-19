import React from 'react';

export const FlatPanel = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-[var(--main-surface)] border border-[var(--border)] ${className}`}>
    {children}
  </div>
);
