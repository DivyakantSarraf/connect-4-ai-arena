import { lazy, Suspense } from 'react';

const LaboratoryPage = lazy(() => import('./LaboratoryPage'));

/**
 * Lazy-loaded route wrapper for the AI Laboratory so Recharts and Lab modules
 * are code-split out of the initial application bundle.
 */
export function LazyLaboratoryPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-border bg-bg-surface p-8 text-center text-sm text-text-secondary"
        >
          Loading AI Laboratory…
        </div>
      }
    >
      <LaboratoryPage />
    </Suspense>
  );
}
