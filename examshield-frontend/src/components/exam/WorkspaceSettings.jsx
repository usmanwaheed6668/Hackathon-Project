import React from 'react';
import { Check, Moon, Sun, X } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext';
import { FontSizeOptions, LayoutOptions } from '../../utils/constants';

const FONT_LABELS = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL',
};

const LAYOUT_LABELS = {
  paletteLeft: 'Left',
  paletteRight: 'Right',
  focus: 'Focus',
};

export function WorkspaceSettings({ open, onClose }) {
  const { preferences, updatePreferences } = usePreferences();

  if (!open) return null;

  return (
    <div
      className="absolute right-6 top-16 w-[340px] bg-surface-container-lowest rounded-xl border border-border-subtle shadow-[var(--shadow-modal)] p-5 z-50"
      role="dialog"
      aria-label="Workspace display settings"
    >
      <div className="flex items-center justify-between pb-3 mb-4 border-b border-border-subtle">
        <h3 className="text-sm font-semibold text-on-surface">Display Settings</h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close workspace settings"
          className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
        >
          <X className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant block mb-2">
            Question Font Size
          </label>
          <div className="grid grid-cols-4 gap-2">
            {FontSizeOptions.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => updatePreferences({ fontSize: sz })}
                className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  preferences.fontSize === sz
                    ? 'bg-primary-tint text-primary border-primary'
                    : 'bg-surface-container-lowest text-on-surface border-border-subtle hover:bg-surface-container-low'
                }`}
              >
                {FONT_LABELS[sz]}
              </button>
            ))}
          </div>
          <p className="mt-2 p-2.5 rounded-lg bg-surface-container-low exam-prose text-on-surface">
            Sample question readability preview.
          </p>
        </div>

        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant block mb-2">
            Palette Layout
          </label>
          <div className="grid grid-cols-3 gap-2">
            {LayoutOptions.map((lay) => (
              <button
                key={lay}
                type="button"
                onClick={() => updatePreferences({ layout: lay })}
                className={`py-2 px-2 rounded-lg text-xs font-medium border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                  preferences.layout === lay
                    ? 'bg-primary-tint text-primary border-primary'
                    : 'bg-surface-container-lowest text-on-surface border-border-subtle hover:bg-surface-container-low'
                }`}
              >
                <div className="w-10 h-6 rounded border border-current/30 flex overflow-hidden">
                  {lay === 'paletteLeft' && (
                    <>
                      <span className="w-3 bg-current/30 h-full" />
                      <span className="flex-1" />
                    </>
                  )}
                  {lay === 'paletteRight' && (
                    <>
                      <span className="flex-1" />
                      <span className="w-3 bg-current/30 h-full" />
                    </>
                  )}
                  {lay === 'focus' && <span className="flex-1" />}
                </div>
                <span>{LAYOUT_LABELS[lay]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
          <span className="text-sm text-on-surface font-medium">Theme</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'light' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                preferences.theme === 'light'
                  ? 'bg-primary-tint text-primary border-primary'
                  : 'border-border-subtle text-on-surface-variant'
              }`}
            >
              <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />
              Light
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ theme: 'dark' })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                preferences.theme === 'dark'
                  ? 'bg-primary-tint text-primary border-primary'
                  : 'border-border-subtle text-on-surface-variant'
              }`}
            >
              <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />
              Dark
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-on-surface font-medium">High Contrast</span>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.highContrast}
            onClick={() => updatePreferences({ highContrast: !preferences.highContrast })}
            className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
              preferences.highContrast ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center">
              {preferences.highContrast && <Check className="w-3 h-3 text-primary" strokeWidth={2.5} />}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
