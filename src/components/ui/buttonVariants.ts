import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-white hover:bg-accent-hover shadow-sm focus-visible:ring-accent',
  secondary:
    'bg-bg-surface text-text-primary border border-border hover:bg-bg-elevated focus-visible:ring-accent',
  ghost:
    'bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-surface focus-visible:ring-accent',
  danger:
    'bg-error/15 text-error border border-error/30 hover:bg-error/25 focus-visible:ring-error',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-sm min-h-[36px]',
  md: 'px-4 py-2 text-sm min-h-[44px]',
  lg: 'px-6 py-3 text-base min-h-[48px]',
};

/** Returns Tailwind classes for button-styled <button> or <Link> elements. */
export function buttonVariants({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg-primary',
    'disabled:opacity-50 disabled:pointer-events-none cursor-pointer',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  );
}
