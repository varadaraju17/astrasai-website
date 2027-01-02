'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu,
  X,
  ChevronDown,
  ArrowUpRight,
  Globe,
  Smartphone,
  Bot,
  TrendingUp,
  Workflow,
  Rocket,
  Search,
  Share2,
} from 'lucide-react';
import MobileNavDrawer from '@/components/layout/MobileNavDrawer';
import NavAuthButton from '@/components/features/auth/NavAuthButton';
import ThemeToggle from '@/components/layout/ThemeToggle';
import { StudioMark } from '@/components/ui/EnterpriseUI';
import { NAV_SERVICES, type NavServiceIconName } from '@/data/navData';

const SERVICE_ICONS: Record<NavServiceIconName, React.ComponentType<{ className?: string }>> = {
  globe: Globe,
  smartphone: Smartphone,
  bot: Bot,
  'trending-up': TrendingUp,
  workflow: Workflow,
  rocket: Rocket,
  search: Search,
  'share-2': Share2,
};

const PRIMARY_LINKS = [
  { name: 'Workspace', href: '/workspace' },
  { name: 'AI Agent', href: '/agent' },
  { name: 'Live Demo', href: '/demo-preview' },
  { name: 'AI Tools', href: '/tools' },
  { name: 'Pricing', href: '/pricing' },
  { name: 'Case Studies', href: '/case-studies' },
  { name: 'Blog', href: '/blog' },
];

const PLATFORM_SHORTCUTS = [
  { name: 'Workspace OS', href: '/workspace', kind: 'agent' as const },
  { name: 'AI Agent Hub', href: '/agent', kind: 'agent' as const },
  { name: 'Website Builder', href: '/demo-preview', kind: 'builder' as const },
  { name: 'Image Studio', href: '/tools/image-studio', kind: 'brand' as const },
  { name: 'Document Studio', href: '/tools/doc-studio', kind: 'docs' as const },
  { name: 'RAG Sandbox', href: '/tools/rag-sandbox', kind: 'rag' as const },
];

const Navbar = () => {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);
  const dropdownTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isWidget = Boolean(pathname && pathname.startsWith('/widget/'));
  const isWorkspaceOs = Boolean(pathname && pathname.startsWith('/workspace'));
  const isWorkspace =
    pathname === '/agent' ||
    pathname === '/demo-preview' ||
    pathname === '/admin' ||
    pathname === '/dashboard' ||
    Boolean(pathname && pathname.startsWith('/tools/'));

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 8);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsServicesOpen(false);
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Dedicated full-screen Workspace OS (/workspace/*) and embed widgets render their own App Shell
  if (isWidget || isWorkspaceOs) return null;

  const handleMouseEnter = () => {
    if (dropdownTimeoutRef.current) clearTimeout(dropdownTimeoutRef.current);
    setIsServicesOpen(true);
  };

  const handleMouseLeave = () => {
    dropdownTimeoutRef.current = setTimeout(() => setIsServicesOpen(false), 160);
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 ${
        isWorkspace
          ? 'site-navbar h-[60px] flex items-center bg-white/85 dark:bg-[#091D26]/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-white/10 porcelain-sidebar'
          : isScrolled
            ? 'site-navbar py-2 px-3 sm:px-5'
            : 'site-navbar py-3 px-3 sm:px-5'
      }`}
    >
      <div
        className={`w-full flex items-center justify-between gap-3 ${
          isWorkspace
            ? 'max-w-full px-4 sm:px-6'
            : isScrolled
              ? 'max-w-[1260px] mx-auto px-3.5 sm:px-5 h-[56px] rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/85 dark:bg-[#091D26]/95 backdrop-blur-xl shadow-[0_14px_34px_-16px_rgba(15,23,42,0.18)] porcelain-sidebar'
              : 'max-w-[1260px] mx-auto px-3.5 sm:px-5 h-[58px] rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#091D26]/95 backdrop-blur-xl shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] porcelain-sidebar'
        }`}
      >
        {/* Brand Mark — Crisp Logo & Bold Two-Tone Wordmark */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0C7C92] dark:focus-visible:ring-[#22D3EE] rounded-xl pr-1"
        >
          <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#07212B] ring-1 ring-[#0C7C92]/30 dark:ring-[#22D3EE]/40 shadow-[0_6px_16px_-6px_rgba(7,33,43,0.45)] group-hover:scale-[1.03] transition-transform shrink-0">
            <Image
              src="/logo.webp"
              alt="Astras AI"
              width={40}
              height={40}
              priority
              className="w-full h-full object-cover"
            />
          </div>
          <span className="font-extrabold tracking-[-0.035em] text-[17px] leading-none text-[#07212B] dark:text-[#ECF6F9] whitespace-nowrap">
            Astras <span className="text-[#0C7C92] dark:text-[#22D3EE]">AI</span>
          </span>
        </Link>

        {/* Crisp Horizontal Navigation with Sliding Pill Indicator */}
        <nav
          aria-label="Primary"
          className="hidden lg:flex items-center gap-0.5 p-1 rounded-xl bg-slate-100/70 border border-slate-200/70 dark:bg-[#061820]/90 dark:border-white/10"
        >
          <div className="relative" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
            <button
              type="button"
              onClick={() => setIsServicesOpen((prev) => !prev)}
              className={`relative px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap ${
                isServicesOpen || pathname?.startsWith('/services')
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-[#B5CDD6] dark:hover:text-white'
              }`}
              aria-expanded={isServicesOpen}
              aria-controls="desktop-services-menu"
            >
              {(isServicesOpen || pathname?.startsWith('/services')) && (
                <motion.span
                  layoutId="nav-active-pill"
                  className="absolute inset-0 rounded-lg bg-white border border-sky-200/80 shadow-[0_2px_8px_-3px_rgba(14,165,233,0.2)] dark:bg-[#143947] dark:border-[#22D3EE]/35 dark:shadow-none"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                />
              )}
              <span className="relative z-10">Services</span>
              <ChevronDown
                className={`relative z-10 w-3.5 h-3.5 transition-transform duration-150 ${
                  isServicesOpen
                    ? 'rotate-180 text-sky-600 dark:text-[#22D3EE]'
                    : 'text-slate-400 dark:text-[#7FA0AD]'
                }`}
              />
            </button>

            <AnimatePresence>
              {isServicesOpen && (
                <motion.div
                  id="desktop-services-menu"
                  initial={{ opacity: 0, y: 8, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.985 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute left-0 top-full pt-3 z-50"
                >
                  <div className="w-[720px] rounded-2xl porcelain-sky shadow-[0_24px_60px_-20px_rgba(15,23,42,0.22)] dark:shadow-[0_28px_64px_-16px_rgba(0,0,0,0.65)] overflow-hidden grid grid-cols-12">
                    <div className="col-span-8 p-4 border-r border-slate-200/80 dark:border-white/10">
                      <div className="flex items-center justify-between px-2 pb-2.5 mb-2 border-b border-slate-200/70 dark:border-white/10">
                        <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-sky-700 dark:text-[#67E8F9]">
                          Solutions
                        </span>
                        <Link
                          href="/services"
                          onClick={() => setIsServicesOpen(false)}
                          className="text-[11px] font-semibold text-slate-700 hover:text-sky-700 dark:text-[#CBE0E7] dark:hover:text-[#67E8F9] inline-flex items-center gap-0.5 transition-colors"
                        >
                          View all <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {NAV_SERVICES.map((item, idx) => {
                          const Icon = SERVICE_ICONS[item.icon];
                          const iconTone =
                            idx % 3 === 0
                              ? 'bg-sky-50 border-sky-200/80 text-sky-700 group-hover/item:bg-sky-100/90 dark:bg-[#22D3EE]/12 dark:border-[#22D3EE]/25 dark:text-[#67E8F9]'
                              : idx % 3 === 1
                                ? 'bg-emerald-50 border-emerald-200/80 text-emerald-700 group-hover/item:bg-emerald-100/90 dark:bg-emerald-500/12 dark:border-emerald-400/25 dark:text-emerald-300'
                                : 'bg-amber-50 border-amber-200/80 text-amber-700 group-hover/item:bg-amber-100/90 dark:bg-amber-500/12 dark:border-amber-400/25 dark:text-amber-300';
                          return (
                            <Link
                              key={item.name}
                              href={item.href}
                              onClick={() => setIsServicesOpen(false)}
                              className="group/item flex items-start gap-2.5 p-2 rounded-xl hover:bg-white/90 dark:hover:bg-[#143947] transition-colors"
                            >
                              <span
                                className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${iconTone}`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                              </span>
                              <div className="min-w-0">
                                <span className="block text-[13px] font-semibold text-slate-900 dark:text-[#ECF6F9] truncate">
                                  {item.name}
                                </span>
                                <span className="block text-[11px] text-slate-500 dark:text-[#9CBCC7] line-clamp-1">
                                  {item.desc}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>

                    <div className="col-span-4 p-4 porcelain-mint border-0 border-l border-slate-200/60 dark:border-white/10 flex flex-col justify-between">
                      <div>
                        <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-emerald-700 dark:text-emerald-300 px-2 pb-2.5 mb-2 border-b border-slate-200/70 dark:border-white/10">
                          AI Lab
                        </p>
                        <div className="space-y-0.5">
                          {PLATFORM_SHORTCUTS.map((tool) => (
                            <Link
                              key={tool.href}
                              href={tool.href}
                              onClick={() => setIsServicesOpen(false)}
                              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-white/90 dark:hover:bg-[#143947] text-[13px] font-medium text-slate-700 hover:text-slate-900 dark:text-[#CBE0E7] dark:hover:text-[#ECF6F9] transition-colors"
                            >
                              <StudioMark kind={tool.kind} className="w-4 h-4 shrink-0" />
                              <span className="truncate">{tool.name}</span>
                            </Link>
                          ))}
                        </div>
                      </div>
                      <Link
                        href="/tools"
                        onClick={() => setIsServicesOpen(false)}
                        className="mt-3 pt-2.5 px-2 border-t border-slate-200/70 dark:border-white/10 text-[12px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-between hover:underline"
                      >
                        <span>All 11 workspaces</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {PRIMARY_LINKS.map((link) => {
            const isActive = pathname === link.href || pathname?.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.name}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                className={`relative px-3 py-1.5 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#B5CDD6] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-lg bg-white border border-sky-200/80 shadow-[0_2px_8px_-3px_rgba(14,165,233,0.2)] dark:bg-[#143947] dark:border-[#22D3EE]/30"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  />
                )}
                <span className="relative z-10">{link.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <NavAuthButton />
          <Link
            href="/contact"
            className="btn-petrol inline-flex items-center gap-1 px-3.5 py-2 text-[13px] font-semibold rounded-xl whitespace-nowrap dark:bg-[#22D3EE] dark:text-[#06161D] dark:hover:bg-[#67E8F9] dark:border-[#22D3EE] dark:shadow-[0_6px_20px_-8px_rgba(34,211,238,0.65)]"
          >
            <span>Start project</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#6DE4F2] dark:text-[#06161D]" />
          </Link>
        </div>

        {/* Mobile Actions */}
        <div className="lg:hidden flex items-center gap-2">
          <ThemeToggle />
          <button
            type="button"
            className="text-slate-900 dark:text-[#ECF6F9] p-2 rounded-xl border border-slate-200/90 bg-white/90 hover:bg-white shadow-sm transition-colors dark:border-white/15 dark:bg-[#0C2530]/90"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle mobile menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-nav-drawer"
          >
            {isMobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isMobileMenuOpen && <MobileNavDrawer onClose={() => setIsMobileMenuOpen(false)} />}
      </AnimatePresence>
    </header>
  );
};

export default Navbar;
