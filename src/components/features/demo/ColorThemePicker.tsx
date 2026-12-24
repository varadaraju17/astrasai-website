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
        <span className="block text-xs font-medium text-[#CBD5E1] mb-2">Color Presets</span>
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
                    ? 'border-[#60A5FA]/70 bg-[#121A30] text-[#F5F7FB]'
                    : 'border-white/[0.08] bg-[#05070E] text-[#94A3B8] hover:border-white/20 hover:text-[#F5F7FB]'
                }`}
              >
                <span className="flex -space-x-1 shrink-0" aria-hidden="true">
                  <span
                    className="w-3 h-3 rounded-full border border-white/20"
                    style={{ backgroundColor: preset.primary }}
                  />
                  <span
                    className="w-3 h-3 rounded-full border border-white/20"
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
        <div className="rounded-xl border border-white/[0.08] bg-[#05070E] p-2.5">
          <label htmlFor="demo-primary-color" className="block text-[11px] text-[#94A3B8] mb-1.5">
            Primary Color
          </label>
          <div className="flex items-center gap-2">
            <input
              id="demo-primary-color"
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-8 h-8 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
            />
            <span className="text-xs font-mono text-[#F5F7FB] uppercase">{primaryColor}</span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#05070E] p-2.5">
          <label htmlFor="demo-accent-color" className="block text-[11px] text-[#94A3B8] mb-1.5">
            Accent Color
          </label>
          <div className="flex items-center gap-2">
            <input
              id="demo-accent-color"
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-8 h-8 rounded-lg border border-white/15 bg-transparent cursor-pointer shrink-0"
            />
            <span className="text-xs font-mono text-[#F5F7FB] uppercase">{accentColor}</span>
          </div>
        </div>
      </div>

      <div className="pt-1">
        <span className="block text-xs font-medium text-[#CBD5E1] mb-2">Preview Theme</span>
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl border border-white/[0.08] bg-[#05070E]">
          <button
            type="button"
            aria-pressed={theme === 'light'}
            onClick={() => setTheme('light')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              theme === 'light'
                ? 'bg-[#121A30] text-[#F5F7FB] border border-white/10'
                : 'text-[#94A3B8] hover:text-[#F5F7FB]'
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
                ? 'bg-[#121A30] text-[#F5F7FB] border border-white/10'
                : 'text-[#94A3B8] hover:text-[#F5F7FB]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </div>
    </>
  );
}
