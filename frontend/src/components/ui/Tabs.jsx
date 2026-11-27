import React from 'react';

export function Tabs({ tabs, activeKey, onChange, className = '' }) {
  return (
    <nav className={`flex gap-6 sm:gap-8 border-b border-border-subtle overflow-x-auto ${className}`} role="tablist">
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.key)}
            className={`relative pb-3 text-sm flex items-center gap-2 transition-colors cursor-pointer ${
              isActive
                ? 'font-medium text-primary'
                : 'font-normal text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`font-mono text-xs px-2 py-0.5 rounded-full ${
                  isActive
                    ? 'bg-primary-tint text-primary font-semibold'
                    : 'bg-surface-container-low text-on-surface-variant'
                }`}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
