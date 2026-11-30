import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  FlaskConical,
  Globe,
  History,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { buttonVariants } from '../../components/ui/buttonVariants';

interface RoadmapCard {
  title: string;
  description: string;
  phase: string;
  icon: typeof Bot;
}

const UPCOMING_MODES: RoadmapCard[] = [
  {
    title: 'Online Multiplayer',
    description: 'Play with friends using unique party codes, real-time sync, and optional AI hints.',
    phase: 'Phase 5',
    icon: Globe,
  },
  {
    title: 'AI Tournaments',
    description: 'Run round-robin tournaments with paired starting colours and live leaderboards.',
    phase: 'Phase 6',
    icon: Trophy,
  },
  {
    title: 'Match History & Replay',
    description: 'Review past games move-by-move with VCR controls and what-if branch exploration.',
    phase: 'Phase 7',
    icon: History,
  },
  {
    title: 'Learn AI',
    description: 'Interactive game tree explorer, step-by-step Alpha-Beta walkthroughs, and quizzes.',
    phase: 'Phase 8',
    icon: BookOpen,
  },
];

/** Landing page introducing Connect Four: The AI Arena and launching Local PvP. */
export function HomePage() {
  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="rounded-2xl border border-border bg-bg-surface p-6 sm:p-10">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-mono text-accent">
            <span className="h-2 w-2 rounded-full bg-piece-red" aria-hidden="true" />
            <span className="h-2 w-2 rounded-full bg-piece-yellow" aria-hidden="true" />
            Phase 1 Ready • Core Engine &amp; Local Arena
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-text-primary">
            Connect Four – The AI Arena
          </h1>

          <p className="text-base text-text-secondary leading-relaxed">
            Play. Compete. Experiment. Understand AI. Start a local two-player match right away,
            built on our shared immutable Connect Four engine.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              to="/play/ai"
              className={buttonVariants({
                size: 'lg',
                variant: 'primary',
                className:
                  'group transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-accent/25',
              })}
            >
              <Bot className="h-5 w-5" aria-hidden="true" />
              Play vs AI
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
            <Link
              to="/play/local"
              className={buttonVariants({
                size: 'lg',
                variant: 'secondary',
                className:
                  'transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md',
              })}
            >
              <Users className="h-5 w-5" aria-hidden="true" />
              Play Local 2-Player
            </Link>
          </div>
        </div>
      </section>

      {/* Active Mode + Upcoming Platform Modules */}
      <section aria-labelledby="modes-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="modes-heading" className="font-display text-xl font-semibold text-text-primary">
            Platform Modules
          </h2>
          <span className="text-xs font-mono text-text-muted">
            Incremental Milestone Build
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Active Local PvP Card */}
          <Link
            to="/play/local"
            className="group rounded-xl border border-accent/50 bg-bg-surface p-5 transition-all duration-200 hover:-translate-y-1 hover:border-accent hover:bg-bg-elevated/60 hover:shadow-lg hover:shadow-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent transition-transform duration-200 group-hover:scale-105 group-hover:bg-accent/25">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-mono font-medium text-success">
                Available
              </span>
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
              Local Player vs Player
            </h3>
            <p className="mt-1.5 text-sm text-text-secondary">
              Two players on the same device with gravity physics, win highlighting, and colour-swap rematches.
            </p>
          </Link>

          {/* Active Player vs AI Card */}
          <Link
            to="/play/ai"
            className="group rounded-xl border border-accent/50 bg-bg-surface p-5 transition-all duration-200 hover:-translate-y-1 hover:border-accent hover:bg-bg-elevated/60 hover:shadow-lg hover:shadow-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent transition-transform duration-200 group-hover:scale-105 group-hover:bg-accent/25">
                <Bot className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-mono font-medium text-success">
                Available
              </span>
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
              Player vs AI
            </h3>
            <p className="mt-1.5 text-sm text-text-secondary">
              Compete against Easy, Medium, and Hard Minimax opponents with live thinking analysis and hints.
            </p>
          </Link>

          {/* Active AI vs AI Arena Card */}
          <Link
            to="/play/ai-battle"
            className="group rounded-xl border border-accent/50 bg-bg-surface p-5 transition-all duration-200 hover:-translate-y-1 hover:border-accent hover:bg-bg-elevated/60 hover:shadow-lg hover:shadow-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent transition-transform duration-200 group-hover:scale-105 group-hover:bg-accent/25">
                <Swords className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-mono font-medium text-success">
                Available
              </span>
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
              AI vs AI Arena
            </h3>
            <p className="mt-1.5 text-sm text-text-secondary">
              Configure two independent AI agents, watch them battle, and compare search metrics in real time.
            </p>
          </Link>

          {/* Active AI Laboratory Card */}
          <Link
            to="/lab"
            className="group rounded-xl border border-accent/50 bg-bg-surface p-5 transition-all duration-200 hover:-translate-y-1 hover:border-accent hover:bg-bg-elevated/60 hover:shadow-lg hover:shadow-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent transition-transform duration-200 group-hover:scale-105 group-hover:bg-accent/25">
                <FlaskConical className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-mono font-medium text-success">
                Available
              </span>
            </div>
            <h3 className="font-display text-base font-semibold text-text-primary group-hover:text-accent transition-colors">
              AI Laboratory
            </h3>
            <p className="mt-1.5 text-sm text-text-secondary">
              Benchmark Minimax, Alpha-Beta, and Move Ordering side-by-side on identical positions.
            </p>
          </Link>

          {/* Upcoming Modules */}
          {UPCOMING_MODES.map((mode) => {
            const Icon = mode.icon;
            return (
              <div
                key={mode.title}
                className="rounded-xl border border-border bg-bg-surface/50 p-5 opacity-75 transition-all duration-200 hover:-translate-y-0.5 hover:opacity-95 hover:border-accent/30 hover:bg-bg-surface/80"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-xs font-mono text-text-muted">
                    {mode.phase}
                  </span>
                </div>
                <h3 className="font-display text-base font-semibold text-text-primary">
                  {mode.title}
                </h3>
                <p className="mt-1.5 text-sm text-text-secondary">
                  {mode.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
