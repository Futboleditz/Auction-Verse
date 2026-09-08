import React from 'react';
import { cn } from '../../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  children?: React.ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
}

export const Button: React.FC<ButtonProps> = ({ 
  className, 
  variant = 'primary', 
  size = 'md', 
  ...props 
}) => {
  const variants = {
    primary: "bg-[#29d39c] text-[#06253c] font-black hover:bg-[#36dcaa] shadow-[0_10px_35px_rgba(39,211,155,.18)]",
    secondary: "border border-[#2bcaa1] bg-[#082442]/70 text-[#dffbf4] font-black hover:bg-[#0a1f45]",
    outline: "border border-[#17305e] text-[#d9e4ff] hover:border-[#29d39c]",
    ghost: "text-[#a8b4ca] hover:bg-[#0a1f45] hover:text-white",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  };
  const sizes = {
    sm: "min-h-10 px-4 text-[12px]",
    md: "min-h-[46px] px-5 py-3 text-[12px]",
    lg: "min-h-12 px-6 py-3 text-[13px]",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29d39c] disabled:opacity-50 disabled:pointer-events-none",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}
