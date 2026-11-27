import React, { useEffect, useState } from 'react';
import { Check, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { usePreferences } from '../../context/PreferencesContext';
import { FontSizeOptions, LayoutOptions, Role } from '../../utils/constants';
import { AppShell } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

const FONT_LABELS = {
  sm: 'Small (14px)',
  md: 'Medium (16px)',
  lg: 'Large (18px)',
  xl: 'Extra Large (20px)',
};

const LAYOUT_LABELS = {
  paletteLeft: 'Palette Left',
  paletteRight: 'Palette Right',
  focus: 'Focus Mode (Drawer)',
};

export function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === Role.Admin;
  const { preferences, updatePreferences, resetToDefaults } = usePreferences();
  const [draft, setDraft] = useState(preferences);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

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
    <AppShell
      breadcrumbs={
        isAdmin ? [{ label: 'Admin', to: '/admin' }, { label: 'Settings' }] : [{ label: 'Settings' }]
      }
    >
      <div className="space-y-6 pb-12 max-w-3xl">
        <div>
          <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
            Settings
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Customize your reading comfort and workspace layout.
          </p>
        </div>

        <Card className="space-y-6">
          {/* Theme */}
          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold text-on-surface">Theme</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, theme: 'light' }))}
                className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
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
                className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-colors cursor-pointer ${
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
          </div>

          {/* High Contrast */}
          <div className="flex items-center justify-between pt-4 border-t border-border-subtle">
            <div>
              <div className="text-sm font-semibold text-on-surface">High Contrast</div>
              <div className="text-xs text-on-surface-variant">
                Strengthens structural borders and ink contrast.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.highContrast}
              onClick={() => setDraft((d) => ({ ...d, highContrast: !d.highContrast }))}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                draft.highContrast ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center">
                {draft.highContrast && <Check className="w-3 h-3 text-primary" strokeWidth={2.5} />}
              </span>
            </button>
          </div>

          {/* Font Size */}
          <div className="space-y-3 pt-4 border-t border-border-subtle">
            <h2 className="text-sm font-semibold text-on-surface">Question Font Size</h2>
            <div className="grid grid-cols-4 gap-2.5">
              {FontSizeOptions.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, fontSize: sz }))}
                  className={`py-2.5 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    draft.fontSize === sz
                      ? 'bg-primary-tint text-primary border-primary font-semibold'
                      : 'border-border-subtle text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  {FONT_LABELS[sz]}
                </button>
              ))}
            </div>
            <div className="p-4 rounded-lg bg-surface-container-low border border-border-subtle">
              <div className="text-xs text-on-surface-variant mb-1">Live preview</div>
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
                Which normal form eliminates transitive dependencies of non-key attributes on the primary key?
              </p>
            </div>
          </div>

          {/* Layout (Candidate workspace only) */}
          {!isAdmin && (
            <div className="space-y-3 pt-4 border-t border-border-subtle">
              <h2 className="text-sm font-semibold text-on-surface">Workspace Palette Layout</h2>
              <div className="grid grid-cols-3 gap-3">
                {LayoutOptions.map((lay) => (
                  <button
                    key={lay}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, layout: lay }))}
                    className={`p-4 rounded-xl border flex flex-col items-center gap-2.5 transition-colors cursor-pointer ${
                      draft.layout === lay
                        ? 'bg-primary-tint text-primary border-primary font-semibold'
                        : 'border-border-subtle text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="w-16 h-10 rounded border border-current/30 flex overflow-hidden">
                      {lay === 'paletteLeft' && (
                        <>
                          <span className="w-4 bg-current/30 h-full" />
                          <span className="flex-1" />
                        </>
                      )}
                      {lay === 'paletteRight' && (
                        <>
                          <span className="flex-1" />
                          <span className="w-4 bg-current/30 h-full" />
                        </>
                      )}
                      {lay === 'focus' && <span className="flex-1" />}
                    </div>
                    <span className="text-xs">{LAYOUT_LABELS[lay]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-border-subtle flex items-center justify-between">
            <Button variant="secondary" onClick={handleReset} disabled={saving}>
              <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
              Reset to defaults
            </Button>
            <Button variant="primary" onClick={handleSave} loading={saving}>
              <Save className="w-4 h-4" strokeWidth={1.5} />
              Save preferences
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
