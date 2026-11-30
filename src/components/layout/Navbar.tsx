import { Link, useLocation } from 'react-router-dom';
import { Cpu, Grid2x2 } from 'lucide-react';
import { cn } from '../../lib/utils';

const NAV_LINKS = [
  { to: '/', label: 'Arena Home' },
  { to: '/play/local', label: 'Local PvP' },
  { to: '/play/ai', label: 'Player vs AI' },
  { to: '/play/ai-battle', label: 'AI vs AI' },
  { to: '/lab', label: 'AI Lab' },
];

/** Top navigation bar with branding and primary route links. */
export function Navbar() {
  const { pathname } = useLocation();

  return (
    <header className="border-b border-border bg-bg-surface/80 backdrop-blur-sm sticky top-0 z-30">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-text-primary hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 border border-accent/30 text-accent">
            <Grid2x2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="font-display text-base font-bold tracking-tight block">
              Connect Four
            </span>
            <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary flex items-center gap-1">
              <Cpu className="h-3 w-3 text-accent" aria-hidden="true" />
              The AI Arena
            </span>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1 sm:gap-2">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'rounded-lg px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-medium transition-colors min-h-[36px] sm:min-h-[40px] inline-flex items-center whitespace-nowrap',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  active
                    ? 'bg-accent/15 text-accent border border-accent/30'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-elevated'
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
