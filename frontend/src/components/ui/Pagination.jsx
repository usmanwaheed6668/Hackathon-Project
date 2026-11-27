import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

function buildPageRange(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  if (current > 3) pages.push('...');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}

export function Pagination({
  currentPage = 1,
  totalPages = 1,
  onPageChange,
  className = '',
}) {
  if (totalPages <= 1) return null;
  const pages = buildPageRange(currentPage, totalPages);

  return (
    <nav aria-label="Pagination" className={`flex items-center gap-1.5 ${className}`}>
      <Button
        variant="secondary"
        size="sm"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
      >
        <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
        Previous
      </Button>

      {pages.map((p, idx) =>
        p === '...' ? (
          <span key={`e-${idx}`} className="px-2 text-xs text-on-surface-variant">
            ...
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === currentPage ? 'page' : undefined}
            className={`w-8 h-8 rounded-lg font-mono text-xs font-medium transition-colors cursor-pointer ${
              p === currentPage
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-lowest border border-border-subtle text-on-surface hover:bg-surface-container-low'
            }`}
          >
            {p}
          </button>
        )
      )}

      <Button
        variant="secondary"
        size="sm"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
      >
        Next
        <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
      </Button>
    </nav>
  );
}
