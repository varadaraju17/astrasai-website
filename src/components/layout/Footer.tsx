'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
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
  const pathname = usePathname();
  // Full-viewport single-screen app workspaces and embed widgets hide the marketing footer
  if (
    pathname === '/agent' ||
    pathname === '/demo-preview' ||
    pathname === '/admin' ||
    pathname === '/dashboard' ||
    pathname?.startsWith('/workspace') ||
    pathname?.startsWith('/tools/') ||
    pathname?.startsWith('/widget/')
  )
    return null;

  return (
    <footer className="bg-white/65 backdrop-blur-md border-t border-[#07212B]/10 pt-14 pb-10 relative">
      <div className="max-w-[1260px] mx-auto px-5 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-12 gap-10 pb-12">
          <div className="space-y-4 col-span-2 md:col-span-4">
            <Link href="/" className="flex items-center gap-2.5 w-fit">
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#07212B] ring-1 ring-[#0C7C92]/30 shadow-[0_6px_16px_-6px_rgba(7,33,43,0.45)] shrink-0">
                <Image
                  src="/logo.webp"
                  alt="Astras AI"
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
              <span className="font-extrabold text-[17px] tracking-[-0.035em] text-[#07212B]">
                Astras <span className="text-[#0C7C92]">AI</span>
              </span>
            </Link>
            <p className="text-[#385763] leading-relaxed text-[13px] max-w-xs">
              AI websites, mobile applications, autonomous agents, and intelligent workspaces built
              with timeless architectural craft.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-surface text-[11px] font-medium text-[#07212B]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              All systems operational
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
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
                    className="p-2 rounded-lg border border-[#07212B]/10 bg-white/80 hover:border-[#0C7C92]/40 text-[#385763] hover:text-[#07212B] transition-colors"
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
                className="p-2 rounded-lg border border-[#07212B]/10 bg-white/80 hover:border-[#0C7C92]/40 text-[#385763] hover:text-[#07212B] transition-colors"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-3.5 h-3.5"
                  aria-hidden="true"
                >
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h2 className="text-[12px] font-semibold text-[#07212B]">Platform</h2>
            <ul className="space-y-2">
              {[
                { label: 'Workspace OS', href: '/workspace' },
                { label: 'AI Agent Hub', href: '/agent' },
                { label: 'Website Builder', href: '/demo-preview' },
                { label: 'Image Studio', href: '/tools/image-studio' },
                { label: 'Marketing Studio', href: '/tools/marketing-studio' },
                { label: 'Document Studio', href: '/tools/doc-studio' },
                { label: 'RAG Sandbox', href: '/tools/rag-sandbox' },
                { label: 'Voice Studio', href: '/tools/voice-studio' },
              ].map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="text-[13px] text-[#385763] hover:text-[#0C7C92] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h2 className="text-[12px] font-semibold text-[#07212B]">Solutions</h2>
            <ul className="space-y-2">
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
                    className="text-[13px] text-[#385763] hover:text-[#0C7C92] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h2 className="text-[12px] font-semibold text-[#07212B]">Company</h2>
            <ul className="space-y-2">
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
                    className="text-[13px] text-[#385763] hover:text-[#0C7C92] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-2">
            <h2 className="text-[12px] font-semibold text-[#07212B]">Connect</h2>
            <ul className="space-y-2.5 text-[13px]">
              <li>
                <a
                  href={`mailto:${BRAND.email}`}
                  className="flex items-center gap-2 text-[#385763] hover:text-[#0C7C92] transition-colors break-all"
                >
                  <Mail className="w-3.5 h-3.5 text-[#0C7C92] shrink-0" />
                  <span>{BRAND.email}</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+918197489255"
                  className="flex items-center gap-2 text-[#385763] hover:text-[#0C7C92] transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#0C7C92] shrink-0" />
                  {BRAND.phone}
                </a>
              </li>
              <li className="flex items-center gap-2 text-[#385763]">
                <MapPin className="w-3.5 h-3.5 text-[#C97A1B] shrink-0" />
                {BRAND.location}
              </li>
              <li>
                <a
                  href={SOCIAL_LINKS.googleBusinessProfile}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#385763] hover:text-[#0C7C92] transition-colors"
                >
                  Google Profile <ExternalLink className="w-3 h-3 text-[#5B7883]" />
                </a>
              </li>
              <li>
                <a
                  href={BRAND.founderLinkedIn}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#385763] hover:text-[#0C7C92] transition-colors"
                >
                  {BRAND.founderName} <ExternalLink className="w-3 h-3 text-[#5B7883]" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-[#07212B]/10 flex flex-col sm:flex-row justify-between items-center gap-4 text-[12px] text-[#4F6E79]">
          <p>&copy; 2026 Astras AI. All rights reserved.</p>
          <div className="flex gap-6">
            <Link href="/privacy-policy" className="hover:text-[#07212B] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms-of-service" className="hover:text-[#07212B] transition-colors">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
