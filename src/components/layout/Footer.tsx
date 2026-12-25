'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Instagram,
  Linkedin,
  MessageCircle,
  Mail,
  Phone,
  MapPin,
  Youtube,
  Facebook,
  ExternalLink,
} from 'lucide-react';
import { BRAND, SOCIAL_LINKS } from '@/data/siteData';

const Footer = () => {
  return (
    <footer className="bg-[#04060C] pt-16 pb-10 relative overflow-hidden">
      <div aria-hidden="true" className="aurora-divider absolute top-0 left-0 right-0" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 ent-grid-subtle opacity-30" />

      <div className="container-width relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-10 pb-12">
          {/* Brand & Live Status */}
          <div className="space-y-4 col-span-2 md:col-span-4">
            <Link href="/" className="flex items-center gap-2.5 w-fit">
              <div className="w-8 h-8 rounded-lg p-[1px] bg-gradient-to-br from-cyan-400/45 via-indigo-400/35 to-fuchsia-400/35">
                <div className="w-full h-full rounded-[7px] bg-[#070B16] flex items-center justify-center p-1">
                  <Image
                    src="/logo.webp"
                    alt="Astras AI Logo"
                    width={28}
                    height={28}
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
              <span className="font-bold text-lg tracking-[0.04em] text-[#F8FAFC]">
                ASTRAS<span className="aurora-text">AI</span>
              </span>
            </Link>
            <p className="text-[#94A3B8] leading-relaxed text-xs max-w-xs">
              Enterprise AI websites, mobile applications, autonomous agents, and intelligent
              workspaces engineered for measurable growth.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 text-[11px] font-medium text-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              All platform systems operational
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {[
                { name: 'Instagram', icon: Instagram, href: SOCIAL_LINKS.instagram },
                { name: 'LinkedIn', icon: Linkedin, href: SOCIAL_LINKS.linkedin },
                { name: 'YouTube', icon: Youtube, href: SOCIAL_LINKS.youtube },
                { name: 'Facebook', icon: Facebook, href: SOCIAL_LINKS.facebook },
                { name: 'WhatsApp', icon: MessageCircle, href: SOCIAL_LINKS.whatsapp },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.name}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={item.name}
                    className="p-2 rounded-lg ent-btn-secondary text-[#94A3B8] hover:text-cyan-200"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </a>
                );
              })}
              <a
                href={SOCIAL_LINKS.twitter}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter)"
                className="p-2 rounded-lg ent-btn-secondary text-[#94A3B8] hover:text-cyan-200"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>

          {/* AI Platform */}
          <div className="space-y-4 md:col-span-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#E2E8F0]">
              Platform
            </h2>
            <ul className="space-y-2.5">
              {[
                { label: 'AI Agent Hub', href: '/agent' },
                { label: 'Website Builder', href: '/demo-preview' },
                { label: 'Document Studio', href: '/tools/doc-studio' },
                { label: 'SEO & Brand', href: '/tools/seo-snapshot' },
                { label: 'Invoice Auditor', href: '/tools/invoice-auditor' },
                { label: 'Voice Studio', href: '/tools/voice-studio' },
                { label: 'Claim Evidence', href: '/tools/claim-evidence' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-[#94A3B8] hover:text-cyan-200 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Solutions */}
          <div className="space-y-4 md:col-span-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#E2E8F0]">
              Solutions
            </h2>
            <ul className="space-y-2.5">
              {[
                { label: 'AI Agents', href: '/services/ai-agents' },
                { label: 'Web Development', href: '/services/ai-website-development' },
                { label: 'Mobile Apps', href: '/services/mobile-app-development' },
                { label: 'Digital Marketing', href: '/services/digital-marketing' },
                { label: 'Automation', href: '/services/business-automation' },
                { label: 'Startup MVP', href: '/services/startup-mvp' },
                { label: 'SEO Growth', href: '/services/seo-optimization' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-[#94A3B8] hover:text-cyan-200 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company */}
          <div className="space-y-4 md:col-span-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#E2E8F0]">
              Company
            </h2>
            <ul className="space-y-2.5">
              {[
                { label: 'About', href: '/about' },
                { label: 'Pricing', href: '/pricing' },
                { label: 'Case Studies', href: '/case-studies' },
                { label: 'Blog', href: '/blog' },
                { label: 'FAQ', href: '/faq' },
                { label: 'Contact', href: '/contact' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-[#94A3B8] hover:text-cyan-200 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Connect */}
          <div className="space-y-4 md:col-span-2">
            <h2 className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-[#E2E8F0]">
              Connect
            </h2>
            <ul className="space-y-3 text-xs">
              <li>
                <a
                  href={`mailto:${BRAND.email}`}
                  className="flex items-center gap-2 text-[#94A3B8] hover:text-cyan-200 transition-colors break-all"
                >
                  <Mail className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>{BRAND.email}</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+918197489255"
                  className="flex items-center gap-2 text-[#94A3B8] hover:text-cyan-200 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  {BRAND.phone}
                </a>
              </li>
              <li className="flex items-center gap-2 text-[#94A3B8]">
                <MapPin className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                {BRAND.location}
              </li>
              <li>
                <a
                  href={SOCIAL_LINKS.googleBusinessProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-cyan-200 transition-colors"
                >
                  Google Profile
                  <ExternalLink className="w-3 h-3 text-cyan-300" />
                </a>
              </li>
              <li>
                <a
                  href={BRAND.founderLinkedIn}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-cyan-200 transition-colors"
                >
                  {BRAND.founderName}
                  <ExternalLink className="w-3 h-3 text-cyan-300" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-[#94A3B8]">
          <p>&copy; 2026 Astras AI. All rights reserved.</p>
          <div className="flex gap-6">
            <Link href="/privacy-policy" className="hover:text-[#F5F7FB] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms-of-service" className="hover:text-[#F5F7FB] transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none select-none text-center mt-8 font-extrabold text-[13.5vw] leading-none tracking-[-0.06em] bg-gradient-to-r from-cyan-400/10 via-indigo-400/15 to-pink-400/10 bg-clip-text text-transparent"
      >
        ASTRAS AI
      </div>
    </footer>
  );
};

export default Footer;
