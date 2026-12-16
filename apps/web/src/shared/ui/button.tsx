import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-300',
  secondary:
    'border border-line bg-white text-ink hover:border-gray-300 hover:bg-subtle disabled:text-muted',
  ghost: 'text-ink-soft hover:bg-subtle hover:text-ink',
  danger: 'border border-red-100 bg-white text-red-600 hover:bg-red-50',
};

const SIZES: Record<Size, string> = {
  sm: 'h-8 rounded-md px-3 text-[13px]',
  md: 'h-10 rounded-lg px-4 text-sm',
  lg: 'h-12 rounded-lg px-5 text-[15px]',
};

export const buttonClass = (variant: Variant = 'primary', size: Size = 'md') =>
  cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed',
    SIZES[size],
    VARIANTS[variant],
  );

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={cn(buttonClass(variant, size), className)} {...props} />;
}
