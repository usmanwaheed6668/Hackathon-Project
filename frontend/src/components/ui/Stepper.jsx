import React from 'react';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Stepper({ steps = [], currentKey }) {
  return (
    <nav aria-label="Builder steps" className="flex items-center gap-2">
      {steps.map((step, idx) => {
        const isActive = step.key === currentKey;
        return (
          <React.Fragment key={step.key}>
            <Link
              to={step.to}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-primary-tint text-primary font-semibold'
                  : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[11px] ${
                  step.valid
                    ? 'bg-answered text-white'
                    : isActive
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {step.valid && !isActive ? (
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                ) : (
                  idx + 1
                )}
              </span>
              <span>{step.label}</span>
            </Link>
            {idx < steps.length - 1 && (
              <div className="w-6 h-px bg-border-subtle" aria-hidden="true" />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
