'use client';

import React from 'react';
import { Building2, Phone } from 'lucide-react';
import { AUTH_INPUT_CLASS, AUTH_USE_CASES } from '@/components/features/auth/authHelpers';

interface SignUpDetailsFieldsProps {
  name: string;
  phone: string;
  company: string;
  industry: string;
  useCase: string;
  onNameChange: (v: string) => void;
  onPhoneChange: (v: string) => void;
  onCompanyChange: (v: string) => void;
  onIndustryChange: (v: string) => void;
  onUseCaseChange: (v: string) => void;
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function SignUpDetailsFields({
  name,
  phone,
  company,
  industry,
  useCase,
  onNameChange,
  onPhoneChange,
  onCompanyChange,
  onIndustryChange,
  onUseCaseChange,
}: SignUpDetailsFieldsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <div className="space-y-1.5">
        <label htmlFor="auth-name" className="block text-xs font-medium text-[#334155]">
          Full Name <span className="text-[#2563EB]">*</span>
        </label>
        <input
          id="auth-name"
          type="text"
          autoComplete="name"
          required
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Varadaraju N Y"
          className={AUTH_INPUT_CLASS}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="auth-phone" className="block text-xs font-medium text-[#334155]">
          Phone / WhatsApp <span className="text-[#475569]">(optional)</span>
        </label>
        <div className="relative">
          <Phone className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="auth-phone"
            type="tel"
            autoComplete="tel"
            maxLength={25}
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="+91 98765 43210"
            className={`${AUTH_INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="auth-company" className="block text-xs font-medium text-[#334155]">
          Company / Brand <span className="text-[#475569]">(optional)</span>
        </label>
        <div className="relative">
          <Building2 className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="auth-company"
            type="text"
            autoComplete="organization"
            maxLength={100}
            value={company}
            onChange={(e) => onCompanyChange(e.target.value)}
            placeholder="Acme Studio"
            className={`${AUTH_INPUT_CLASS} pl-9`}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="auth-industry" className="block text-xs font-medium text-[#334155]">
          Industry <span className="text-[#475569]">(optional)</span>
        </label>
        <input
          id="auth-industry"
          type="text"
          maxLength={60}
          value={industry}
          onChange={(e) => onIndustryChange(e.target.value)}
          placeholder="SaaS, Healthcare, Retail..."
          className={AUTH_INPUT_CLASS}
        />
      </div>

      <div className="space-y-1.5 sm:col-span-2">
        <label htmlFor="auth-usecase" className="block text-xs font-medium text-[#334155]">
          What best describes you?
        </label>
        <select
          id="auth-usecase"
          value={useCase}
          onChange={(e) => onUseCaseChange(e.target.value)}
          className={AUTH_INPUT_CLASS}
        >
          {AUTH_USE_CASES.map((opt) => (
            <option key={opt} value={opt} className="bg-[#F3F5FA]">
              {opt}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
