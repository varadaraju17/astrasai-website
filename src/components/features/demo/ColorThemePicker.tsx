'use client';

import React, { useMemo } from 'react';
import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '@/types';
import { COLOR_PRESETS } from '@/components/features/demo/presets';

interface ColorThemePickerProps {
  primaryColor: string;
  setPrimaryColor: (v: string) => void;
  accentColor: string;
  setAccentColor: (v: string) => void;
  theme: ThemeMode;
  setTheme: (v: ThemeMode) => void;
}

export default function ColorThemePicker({
  primaryColor,
  setPrimaryColor,
  accentColor,
  setAccentColor,
  theme,
  setTheme,
}: ColorThemePickerProps) {
  const activePresetName = useMemo(() => {
    const match = COLOR_PRESETS.find(
      (p) =>
        p.primary.toLowerCase() === primaryColor.toLowerCase() &&
        p.accent.toLowerCase() === accentColor.toLowerCase()
    );
    return match?.name ?? null;
  }, [primaryColor, accentColor]);

  return (
    <>
      <div className="pt-2">
        <span className="block text-xs font-medium text-[#334155] mb-2">Color Presets</span>
        <div className="grid grid-cols-3 gap-2">
          {COLOR_PRESETS.map((preset) => {
            const isActive = activePresetName === preset.name;
            return (
              <button
                key={preset.name}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setPrimaryColor(preset.primary);
                  setAccentColor(preset.accent);
                }}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium transition-all ${
                  isActive
                    ? 'border-[#60A5FA]/70 bg-[#F3F5FA] text-[#0F172A]'
                    : 'border-slate-900/[0.08] bg-white text-[#475569] hover:border-slate-900/[0.14] hover:text-[#0F172A]'
                }`}
              >
                <span className="flex -space-x-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-3 h-3 rounded-full border border-slate-900/[0.14]"
                    style={{ backgroundColor: preset.primary }}
                  />
                  <span
                    className="w-3 h-3 rounded-full border border-slate-900/[0.14]"
                    style={{ backgroundColor: preset.accent }}
                  />
                </span>
                <span className="truncate">{preset.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-1">
        <div className="rounded-xl border border-slate-900/[0.08] bg-white p-2.5">
          <label htmlFor="demo-primary-color" className="block text-[11px] text-[#475569] mb-1.5">
            Primary Color
          </label>
          <div className="flex items-center gap-2">
            <input
              id="demo-primary-color"
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-8 h-8 rounded-lg border border-slate-900/[0.14] bg-transparent cursor-pointer shrink-0"
            />
            <span className="text-xs font-mono text-[#0F172A] uppercase">{primaryColor}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-900/[0.08] bg-white p-2.5">
          <label htmlFor="demo-accent-color" className="block text-[11px] text-[#475569] mb-1.5">
            Accent Color
          </label>
          <div className="flex items-center gap-2">
            <input
              id="demo-accent-color"
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-8 h-8 rounded-lg border border-slate-900/[0.14] bg-transparent cursor-pointer shrink-0"
            />
            <span className="text-xs font-mono text-[#0F172A] uppercase">{accentColor}</span>
          </div>
        </div>
      </div>

      <div className="pt-1">
        <span className="block text-xs font-medium text-[#334155] mb-2">Preview Theme</span>
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-slate-900/[0.08] bg-white">
          <button
            type="button"
            aria-pressed={theme === 'light'}
            onClick={() => setTheme('light')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'light'
                ? 'bg-[#F3F5FA] text-[#0F172A] border border-slate-900/[0.1]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
          <button
            type="button"
            aria-pressed={theme === 'dark'}
            onClick={() => setTheme('dark')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'dark'
                ? 'bg-[#F3F5FA] text-[#0F172A] border border-slate-900/[0.1]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </div>
    </>
  );
}
