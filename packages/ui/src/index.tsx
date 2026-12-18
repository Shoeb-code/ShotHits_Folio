import React from 'react';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const DESIGN_TOKENS = {
  colors: {
    canvas: '#FAF8FF',
    surface: '#FFFFFF',
    surfaceSoft: '#F3EFFD',
    border: '#E7E1FA',
    borderStrong: '#D5CCF6',
    textPrimary: '#1E1B4B',
    textSecondary: '#475569',
    sky: '#38BDF8',
    lavender: '#A78BFA',
    purple: '#7C3AED',
    coral: '#FB7185',
    yellow: '#FACC15',
    mint: '#34D399',
    peach: '#FDBA74',
  },
} as const;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'sunny' | 'mint';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-violet-600 hover:bg-violet-500 text-white shadow-md shadow-violet-200 border border-violet-500/20',
    secondary:
      'bg-white hover:bg-violet-50 text-[#1E1B4B] border border-[#DDD5F8] shadow-sm',
    outline:
      'bg-transparent hover:bg-violet-50 text-[#1E1B4B] border-2 border-[#D4C9F7]',
    ghost:
      'bg-transparent hover:bg-violet-100/70 text-slate-600 hover:text-[#1E1B4B] border border-transparent',
    danger:
      'bg-rose-500 hover:bg-rose-400 text-white shadow-sm shadow-rose-200 border border-rose-400/20',
    sunny:
      'bg-amber-300 hover:bg-amber-200 text-[#1E1B4B] shadow-md shadow-amber-100 border border-amber-400/40 font-semibold',
    mint:
      'bg-emerald-400 hover:bg-emerald-300 text-[#064E3B] shadow-md shadow-emerald-100 border border-emerald-500/30 font-semibold',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3.5 text-xs rounded-full gap-1.5',
    md: 'h-11 px-5 text-sm rounded-full gap-2',
    lg: 'h-12 px-7 text-base rounded-full gap-2.5',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-all duration-150 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2 focus:ring-offset-[#FAF8FF] disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'accent' | 'emerald' | 'amber' | 'rose' | 'sky';
  className?: string;
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  const variants: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-slate-100 text-slate-700 border-slate-200',
    accent: 'bg-violet-100 text-violet-700 border-violet-200',
    emerald: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-100 text-amber-800 border-amber-200',
    rose: 'bg-rose-100 text-rose-700 border-rose-200',
    sky: 'bg-sky-100 text-sky-700 border-sky-200',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold tracking-wide rounded-full border',
        variants[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function SurfaceCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-3xl bg-white border border-[#E7E1FA] shadow-[0_12px_32px_-12px_rgba(99,102,241,0.12)]',
        className
      )}
    >
      {children}
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full h-11 px-4 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-violet-400 focus:ring-2 focus:ring-violet-200 transition-all',
        className
      )}
      {...props}
    />
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-3xl bg-white border border-[#E7E1FA] shadow-2xl overflow-hidden text-[#1E1B4B]"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EFEAFB]">
          <h3 className="text-base font-bold text-[#1E1B4B]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-[#1E1B4B] text-sm font-medium px-3 py-1 rounded-full hover:bg-violet-50 cursor-pointer"
          >
            Close
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
