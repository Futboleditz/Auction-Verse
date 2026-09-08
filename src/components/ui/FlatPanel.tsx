import React from 'react';

export const FlatPanel = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <div className={`bg-[var(--main-surface)] border border-[var(--border)] shadow-[0_18px_35px_rgba(0,0,0,.22)] ${className}`}>
    {children}
  </div>
);
