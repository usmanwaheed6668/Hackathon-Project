import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Award,
  BookOpen,
  ClipboardList,
  FileQuestion,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../utils/constants';

const candidateNavItems = [
  { to: '/candidate', label: 'My Exams', icon: ClipboardList, end: true },
  { to: '/candidate/results', label: 'My Results', icon: Award, end: false },
  { to: '/candidate/settings', label: 'Settings', icon: Settings, end: false },
];

const adminNavItems = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users, end: false },
  { to: '/admin/exams', label: 'Exams', icon: BookOpen, end: false },
  { to: '/admin/question-bank', label: 'Question Bank', icon: FileQuestion, end: false },
  { to: '/admin/audit-log', label: 'Audit Log', icon: History, end: false },
  { to: '/admin/settings', label: 'Settings', icon: Settings, end: false },
];

const examinerNavItems = [
  { to: '/examiner', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/examiner/exams', label: 'Exams', icon: BookOpen, end: false },
  { to: '/examiner/question-bank', label: 'Question Bank', icon: FileQuestion, end: false },
  { to: '/examiner/import', label: 'Import', icon: Upload, end: false },
  { to: '/examiner/settings', label: 'Settings', icon: Settings, end: false },
];

export function Sidebar({ mobileOpen = false, onCloseMobile }) {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === Role.Admin;
  const isExaminer = user?.role === Role.Examiner;
  const navItems = isAdmin ? adminNavItems : isExaminer ? examinerNavItems : candidateNavItems;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-inverse-surface/40 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 h-full w-[248px] bg-surface-container-lowest border-r border-border-subtle z-50 flex flex-col justify-between select-none transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex flex-col">
          <div className="h-14 px-4 flex items-center justify-between gap-2.5 border-b border-border-subtle">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center text-on-primary shrink-0">
                <Shield className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col leading-tight">
                <span className="text-base font-bold text-on-surface tracking-tight">ExamShield</span>
                {(isAdmin || isExaminer) && (
                  <span className="text-[11px] font-medium text-on-surface-variant">
                    {isAdmin ? 'Admin console' : 'Examiner'}
                  </span>
                )}
              </div>
            </div>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <nav
            className="p-2 flex flex-col gap-1"
            aria-label={isAdmin ? 'Admin navigation' : isExaminer ? 'Examiner navigation' : 'Candidate navigation'}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onCloseMobile}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-4 py-2.5 rounded-lg text-sm transition-colors ${
                      isActive
                        ? 'bg-primary-soft text-primary font-medium border-l-[3px] border-primary pl-[13px] rounded-l-none'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" strokeWidth={1.5} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-border-subtle bg-surface-container-low flex flex-col gap-3">
          <div>
            {isExaminer && user?.fullName && (
              <div className="text-xs font-medium text-on-surface truncate" title={user.fullName}>
                {user.fullName}
              </div>
            )}
            <div className="text-xs text-on-surface-variant truncate" title={user?.email || ''}>
              {user?.email || '—'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="flex items-center gap-2 text-xs font-medium text-on-surface-variant hover:text-danger transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
