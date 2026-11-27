import React from 'react';
import { ChevronRight, Home, Menu, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { Role } from '../../utils/constants';

export function Topbar({ breadcrumbs = [], onOpenMobileNav }) {
  const { user } = useAuth();
  const { status, lastLatencyMs } = useNetwork();
  const homePath =
    user?.role === Role.Admin
      ? '/admin'
      : user?.role === Role.Examiner
      ? '/examiner'
      : '/candidate';

  const statusConfig = {
    online: {
      label: 'Online',
      dot: 'bg-answered',
      text: 'text-answered',
      pill: 'bg-answered-bg border-answered-border',
    },
    unstable: {
      label: 'Unstable',
      dot: 'bg-review',
      text: 'text-review',
      pill: 'bg-review-bg border-review-border',
    },
    offline: {
      label: 'Offline',
      dot: 'bg-danger',
      text: 'text-danger',
      pill: 'bg-danger-bg border-danger-border',
    },
  }[status];

  return (
    <header className="fixed top-0 left-0 lg:left-[248px] right-0 h-14 bg-surface-container-lowest border-b border-border-subtle z-30 px-4 lg:px-8 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {onOpenMobileNav && (
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" strokeWidth={1.5} />
          </button>
        )}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 sm:gap-2 text-xs text-on-surface-variant min-w-0 truncate">
        <Link
          to={homePath}
          aria-label="Home"
          className="hover:text-on-surface transition-colors flex items-center"
        >
          <Home className="w-4 h-4" strokeWidth={1.5} />
        </Link>
        {breadcrumbs.map((crumb, idx) => (
          <React.Fragment key={idx}>
            <ChevronRight className="w-3.5 h-3.5 text-outline" strokeWidth={1.5} />
            {crumb.to ? (
              <Link to={crumb.to} className="hover:text-on-surface transition-colors">
                {crumb.label}
              </Link>
            ) : (
              <span className="font-medium text-on-surface text-sm">{crumb.label}</span>
            )}
          </React.Fragment>
        ))}
      </nav>
      </div>

      <div className="flex items-center gap-3 sm:gap-5 shrink-0">
        <div
          className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full border text-xs font-medium ${statusConfig.pill}`}
          aria-live="polite"
        >
          <span className={`w-2 h-2 rounded-full ${statusConfig.dot}`} />
          <span className={statusConfig.text}>{statusConfig.label}</span>
          <span className="hidden sm:inline font-mono text-on-surface-variant pl-1.5 border-l border-outline-variant">
            {lastLatencyMs !== null ? `${lastLatencyMs}ms` : '—'}
          </span>
        </div>

        <div className="hidden sm:block h-6 w-px bg-border-subtle" />

        <div className="flex items-center gap-2">
          <div className="hidden md:block text-right">
            <div className="flex items-center gap-1.5 justify-end">
              <span className="text-sm font-medium text-on-surface leading-tight">
                {user?.fullName || 'Candidate'}
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-surface-container-high text-on-surface-variant uppercase">
                {user?.role || 'Candidate'}
              </span>
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-on-primary">
            <User className="w-4 h-4" strokeWidth={1.5} />
          </div>
        </div>
      </div>
    </header>
  );
}
