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
    <footer className="bg-[#05070E] pt-16 pb-10 relative overflow-hidden">
      <div aria-hidden="true" className="aurora-divider absolute top-0 left-0 right-0" />
      <div className="container-width relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 pb-12">
          {/* Brand Column */}
          <div className="space-y-4 col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2.5 w-fit">
              <Image
                src="/logo.webp"
                alt="Astras AI Logo"
                width={32}
                height={32}
                className="w-8 h-8 object-contain"
              />
              <span className="font-bold text-lg tracking-[0.04em] text-[#F5F7FB]">
                ASTRAS<span className="aurora-text">AI</span>
              </span>
            </Link>
            <p className="text-[#94A3B8] leading-relaxed text-xs">
              We build AI agents, websites, and apps that automate your work and grow your revenue.
            </p>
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
                    className="p-2 rounded-lg border border-white/[0.08] bg-[#0B101C] text-[#94A3B8] hover:text-[#60A5FA] hover:border-[#3B82F6]/40 transition-colors"
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                );
              })}
              <a
                href={SOCIAL_LINKS.twitter}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter)"
                className="p-2 rounded-lg border border-white/[0.08] bg-[#0B101C] text-[#94A3B8] hover:text-[#60A5FA] hover:border-[#3B82F6]/40 transition-colors"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4" aria-hidden="true">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>

          {/* Company */}
          <div className="space-y-4">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#F5F7FB]">
              Company
            </h2>
            <ul className="space-y-2.5">
              {[
                { label: 'About', href: '/about' },
                { label: 'Services', href: '/services' },
                { label: 'Pricing', href: '/pricing' },
                { label: 'Live Demo', href: '/demo-preview' },
                { label: 'Case Studies', href: '/case-studies' },
                { label: 'Blog', href: '/blog' },
                { label: 'FAQ', href: '/faq' },
                { label: 'Contact', href: '/contact' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Services */}
          <div className="space-y-4">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#F5F7FB]">
              Services
            </h2>
            <ul className="space-y-2.5">
              {[
                { label: 'AI Agents', href: '/services/ai-agents' },
                { label: 'Web Development', href: '/services/ai-website-development' },
                { label: 'Mobile Apps', href: '/services/mobile-app-development' },
                { label: 'Digital Marketing', href: '/services/digital-marketing' },
                { label: 'Business Automation', href: '/services/business-automation' },
                { label: 'Startup MVP', href: '/services/startup-mvp' },
                { label: 'SEO Optimization', href: '/services/seo-optimization' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-xs text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="space-y-4">
            <h2 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#F5F7FB]">
              Contact
            </h2>
            <ul className="space-y-3 text-xs">
              <li>
                <a
                  href={`mailto:${BRAND.email}`}
                  className="flex items-center gap-2.5 text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                  {BRAND.email}
                </a>
              </li>
              <li>
                <a
                  href="tel:+918197489255"
                  className="flex items-center gap-2.5 text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                  {BRAND.phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5 text-[#94A3B8]">
                <MapPin className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                {BRAND.location}
              </li>
              <li>
                <a
                  href={SOCIAL_LINKS.googleBusinessProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                >
                  Google Business Profile
                  <ExternalLink className="w-3 h-3 text-[#60A5FA]" />
                </a>
              </li>
              <li>
                <a
                  href={BRAND.founderLinkedIn}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[#94A3B8] hover:text-[#60A5FA] transition-colors"
                >
                  Founder: {BRAND.founderName}
                  <ExternalLink className="w-3 h-3 text-[#60A5FA]" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-white/[0.07] flex flex-col sm:flex-row justify-between items-center gap-4 text-[11px] text-[#94A3B8]">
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

      {/* Subtle Aurora Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none text-center mt-8 font-extrabold text-[14vw] leading-none tracking-[-0.06em] bg-gradient-to-r from-cyan-400/15 via-violet-400/15 to-pink-400/15 bg-clip-text text-transparent"
      >
        ASTRAS AI
      </div>
    </footer>
  );
};

export default Footer;
