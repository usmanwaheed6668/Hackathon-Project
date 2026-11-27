import React, { useEffect, useState } from 'react';
import { Check, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { usePreferences } from '../../../context/PreferencesContext';
import { FontSizeOptions, GradingLayout } from '../../../utils/constants';
import { AppShell } from '../../../components/layout/AppShell';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Switch } from '../../../components/ui/Switch';

const FONT_LABELS = {
  sm: 'S',
  md: 'M',
  lg: 'L',
  xl: 'XL',
};

export function ExaminerSettingsPage() {
  const { preferences, updatePreferences, resetToDefaults } = usePreferences();
  const [draft, setDraft] = useState(preferences);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(preferences);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updatePreferences(draft);
      toast.success('Preferences saved');
    } catch (err) {
      toast.error(err?.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const defaults = await resetToDefaults();
      setDraft(defaults);
      toast.success('Preferences reset to defaults');
    } catch (err) {
      toast.error(err?.message || 'Failed to reset preferences');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell breadcrumbs={[{ label: 'Examiner', to: '/examiner' }, { label: 'Settings' }]}>
      <div className="space-y-6 pb-12 max-w-3xl">
        <div>
          <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
            Settings
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Configure interface display and grading workspace defaults.
          </p>
        </div>

        {/* Interface Section */}
        <Card className="space-y-6">
          <h2 className="text-base font-semibold text-on-surface">Interface</h2>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, theme: 'light' }))}
              className={`p-4 rounded-xl border flex items-center gap-3 text-left cursor-pointer ${
                draft.theme === 'light'
                  ? 'bg-primary-soft border-2 border-primary text-on-surface'
                  : 'border-border-subtle text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              <Sun className="w-5 h-5 text-primary" strokeWidth={1.5} />
              <div>
                <div className="text-sm font-semibold text-on-surface">Light</div>
                <div className="text-xs text-on-surface-variant">High-clarity paper surface</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, theme: 'dark' }))}
              className={`p-4 rounded-xl border flex items-center gap-3 text-left cursor-pointer ${
                draft.theme === 'dark'
                  ? 'bg-primary-soft border-2 border-primary text-on-surface'
                  : 'border-border-subtle text-on-surface-variant hover:bg-surface-container-low'
              }`}
            >
              <Moon className="w-5 h-5 text-primary" strokeWidth={1.5} />
              <div>
                <div className="text-sm font-semibold text-on-surface">Dark</div>
                <div className="text-xs text-on-surface-variant">Low-glare dark workspace</div>
              </div>
            </button>
          </div>

          <div className="space-y-2.5">
            <span className="text-sm font-medium text-on-surface block">Script text size</span>
            <div className="grid grid-cols-4 gap-2">
              {FontSizeOptions.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, fontSize: sz }))}
                  className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                    draft.fontSize === sz
                      ? 'bg-primary-tint text-primary border-primary'
                      : 'border-border-subtle text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  {FONT_LABELS[sz]}
                </button>
              ))}
            </div>
            <div className="p-4 rounded-lg bg-surface-container-low border border-border-subtle space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-on-surface-variant">
                Sample preview
              </div>
              <p
                style={{
                  fontSize:
                    draft.fontSize === 'sm'
                      ? '14px'
                      : draft.fontSize === 'lg'
                      ? '18px'
                      : draft.fontSize === 'xl'
                      ? '20px'
                      : '16px',
                }}
                className="text-on-surface leading-relaxed"
              >
                Sample written answer: LRU satisfies the stack inclusion property, so adding page frames never increases page faults.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
            <div>
              <div className="text-sm font-medium text-on-surface">High contrast</div>
              <div className="text-xs text-on-surface-variant">
                Increases contrast of text and borders.
              </div>
            </div>
            <Switch
              checked={!!draft.highContrast}
              onChange={(v) => setDraft((d) => ({ ...d, highContrast: v }))}
            />
          </div>
        </Card>

        {/* Grading Workspace Defaults */}
        <Card className="space-y-5">
          <h2 className="text-base font-semibold text-on-surface">Grading workspace defaults</h2>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, gradingLayout: GradingLayout.SplitScreen }))}
              className={`p-4 rounded-xl border text-left space-y-2 cursor-pointer ${
                draft.gradingLayout === GradingLayout.SplitScreen
                  ? 'bg-primary-soft border-2 border-primary'
                  : 'border-border-subtle hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface">Split screen</span>
                {draft.gradingLayout === GradingLayout.SplitScreen && (
                  <Check className="w-4 h-4 text-primary" strokeWidth={2} />
                )}
              </div>
              <p className="text-xs text-on-surface-variant">
                Questions on the left, model answers and navigator on the right.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setDraft((d) => ({ ...d, gradingLayout: GradingLayout.StackedDrawer }))}
              className={`p-4 rounded-xl border text-left space-y-2 cursor-pointer ${
                draft.gradingLayout === GradingLayout.StackedDrawer
                  ? 'bg-primary-soft border-2 border-primary'
                  : 'border-border-subtle hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface">Stacked drawer</span>
                {draft.gradingLayout === GradingLayout.StackedDrawer && (
                  <Check className="w-4 h-4 text-primary" strokeWidth={2} />
                )}
              </div>
              <p className="text-xs text-on-surface-variant">
                Wider question cards with model answer opened in a drawer.
              </p>
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
            <div>
              <div className="text-sm font-medium text-on-surface">
                Auto-advance to next script
              </div>
              <div className="text-xs text-on-surface-variant">
                Opens the next ungraded script after marking one as evaluated.
              </div>
            </div>
            <Switch
              checked={!!draft.autoAdvance}
              onChange={(v) => setDraft((d) => ({ ...d, autoAdvance: v }))}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
            <div>
              <div className="text-sm font-medium text-on-surface">Blind grading</div>
              <div className="text-xs text-on-surface-variant">
                Hide candidate names while you grade; names are shown again in results.
              </div>
            </div>
            <Switch
              checked={!!draft.blindGrading}
              onChange={(v) => setDraft((d) => ({ ...d, blindGrading: v }))}
            />
          </div>
        </Card>

        <div className="flex items-center justify-between">
          <Button variant="secondary" onClick={handleReset} disabled={saving}>
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
            Reset to defaults
          </Button>
          <Button onClick={handleSave} loading={saving} disabled={!isDirty}>
            <Save className="w-4 h-4" strokeWidth={1.5} />
            Save preferences
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
