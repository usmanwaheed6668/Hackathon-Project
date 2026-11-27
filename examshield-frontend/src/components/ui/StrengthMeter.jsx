import React from 'react';
import { Check } from 'lucide-react';
import { usePasswordStrength } from '../../hooks/usePasswordStrength';

export function StrengthMeter({ password }) {
  const { criteria, score, maxScore, label } = usePasswordStrength(password);

  const barColor =
    score >= 5 ? 'bg-answered' : score >= 3 ? 'bg-review' : 'bg-danger';

  const textColor =
    score >= 5 ? 'text-answered' : score >= 3 ? 'text-review' : 'text-danger';

  const checks = [
    { key: 'minLength', label: '8+ chars', ok: criteria.minLength },
    { key: 'hasUpper', label: 'Uppercase', ok: criteria.hasUpper },
    { key: 'hasLower', label: 'Lowercase', ok: criteria.hasLower },
    { key: 'hasDigit', label: 'Digit', ok: criteria.hasDigit },
    { key: 'hasSymbol', label: 'Symbol', ok: criteria.hasSymbol },
  ];

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-on-surface-variant">Password strength</span>
        <span className={`font-semibold ${password ? textColor : 'text-on-surface-variant'}`}>
          {password ? label : '—'}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1">
        {Array.from({ length: maxScore }, (_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-colors ${
              password && i < score ? barColor : 'bg-surface-container-high'
            }`}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
        {checks.map((c) => (
          <span
            key={c.key}
            className={`inline-flex items-center gap-1 ${
              c.ok ? 'text-answered font-medium' : 'text-on-surface-variant'
            }`}
          >
            <Check className={`w-3 h-3 ${c.ok ? 'opacity-100' : 'opacity-30'}`} strokeWidth={2} />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}
