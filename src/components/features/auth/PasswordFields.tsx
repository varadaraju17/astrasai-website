'use client';

import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AUTH_INPUT_CLASS } from '@/components/features/auth/authHelpers';

interface PasswordFieldsProps {
  mode: 'signin' | 'signup';
  password: string;
  confirmPassword: string;
  showPassword: boolean;
  strength: { score: number; label: string; color: string };
  onPasswordChange: (v: string) => void;
  onConfirmPasswordChange: (v: string) => void;
  onToggleShow: () => void;
  onForgotPassword: () => void;
}

export default function PasswordFields({
  mode,
  password,
  confirmPassword,
  showPassword,
  strength,
  onPasswordChange,
  onConfirmPasswordChange,
  onToggleShow,
  onForgotPassword,
}: PasswordFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className={`space-y-1.5 ${mode === 'signin' ? 'sm:col-span-2' : ''}`}>
          <div className="flex items-center justify-between">
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#334155]">
              Password <span className="text-[#2563EB]">*</span>
            </label>
            {mode === 'signin' && (
              <button
                type="button"
                onClick={onForgotPassword}
                className="text-[11px] font-medium text-[#2563EB] hover:text-[#4F46E5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60 rounded px-1"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder="Minimum 6 characters"
              className={`${AUTH_INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={onToggleShow}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] p-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]/60"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mode === 'signup' && (
          <div className="space-y-1.5">
            <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#334155]">
              Confirm Password <span className="text-[#2563EB]">*</span>
            </label>
            <input
              id="auth-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => onConfirmPasswordChange(e.target.value)}
              placeholder="Re-enter password"
              className={AUTH_INPUT_CLASS}
            />
          </div>
        )}
      </div>

      {mode === 'signup' && password.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.score >= step ? strength.color : 'bg-slate-900/[0.05]'
                }`}
              />
            ))}
          </div>
          <p className="text-[11px] text-[#475569]">
            Password strength: <span className="text-[#334155] font-medium">{strength.label}</span>
          </p>
        </div>
      )}
    </>
  );
}
