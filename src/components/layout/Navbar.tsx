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
import { IconVessel, StudioMark } from '@/components/ui/EnterpriseUI';
import { NAV_LINKS, NAV_SERVICES, type NavServiceIconName } from '@/data/navData';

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

const PLATFORM_SHORTCUTS = [
  { name: 'AI Agent Hub', href: '/agent', kind: 'agent' as const },
  { name: 'Website Builder', href: '/demo-preview', kind: 'builder' as const },
  { name: 'Document Studio', href: '/tools/doc-studio', kind: 'docs' as const },
  { name: 'SEO & Brand', href: '/tools/seo-snapshot', kind: 'seo' as const },
  { name: 'Voice Studio', href: '/tools/voice-studio', kind: 'voice' as const },
];

const Navbar = () => {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);
  const dropdownTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 16);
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

  const handleMouseEnter = () => {
    if (dropdownTimeoutRef.current) clearTimeout(dropdownTimeoutRef.current);
    setIsServicesOpen(true);
  };

  const handleMouseLeave = () => {
    dropdownTimeoutRef.current = setTimeout(() => setIsServicesOpen(false), 180);
  };

  return (
    <motion.nav
      initial={{ y: -18, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-white/95 backdrop-blur-2xl border-b border-slate-900/[0.08] py-2.5'
          : 'bg-white/80 backdrop-blur-xl border-b border-transparent py-3.5'
      }`}
    >
      <div className="container-width flex items-center justify-between gap-4">
        {/* Brand Lockup */}
        <Link href="/" className="group flex items-center gap-2.5 focus:outline-none shrink-0">
          <div className="relative w-9 h-9 rounded-xl p-[1px] bg-gradient-to-br from-[#38BDF8] via-[#818CF8] to-[#F472B6]">
            <div className="w-full h-full rounded-[11px] bg-[#F8FAFC] flex items-center justify-center p-1">
              <Image
                src="/logo.webp"
                alt="Astras AI Logo"
                title="Astras AI Logo"
                width={32}
                height={32}
                priority
                className="w-full h-full object-contain"
              />
            </div>
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-bold tracking-[0.04em] text-[17px] text-[#0F172A]">
              ASTRAS<span className="aurora-text">AI</span>
            </span>
            <span className="text-[9px] font-mono uppercase tracking-[0.22em] text-[#475569] mt-0.5 hidden sm:block">
              Enterprise Suite
            </span>
          </div>
        </Link>

        {/* Desktop Glass Rail */}
        <div className="hidden lg:flex items-center gap-3">
          <div className="relative flex items-center rounded-full border border-slate-900/[0.1] bg-[#F8FAFC] p-1 shadow-[inset_0_1px_0_rgba(255,255,255,1)] backdrop-blur-xl">
            <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
              <button
                type="button"
                onClick={() => setIsServicesOpen((prev) => !prev)}
                className={`px-3.5 py-1.5 text-[13px] font-medium transition-all flex items-center gap-1 rounded-full ${
                  isServicesOpen || pathname?.startsWith('/services')
                    ? 'text-[#0F172A] bg-slate-900/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.03]'
                }`}
                aria-expanded={isServicesOpen}
                aria-controls="desktop-services-menu"
              >
                <span>Services</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    isServicesOpen ? 'rotate-180 text-cyan-700' : 'text-[#475569]'
                  }`}
                />
              </button>

              <AnimatePresence>
                {isServicesOpen && (
                  <motion.div
                    id="desktop-services-menu"
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute left-0 top-full pt-3.5 z-50"
                  >
                    <div className="relative w-[760px] max-w-[calc(100vw-2rem)] rounded-2xl ent-panel overflow-hidden text-left">
                      <div className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] aurora-top-line" />

                      <div className="grid grid-cols-12">
                        {/* Services Grid */}
                        <div className="col-span-8 p-5 border-r border-slate-900/[0.08]">
                          <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-slate-900/[0.08]">
                            <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#4F46E5]">
                              Brahmastra AI Solutions
                            </span>
                            <Link
                              href="/services"
                              onClick={() => setIsServicesOpen(false)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 hover:text-[#0F172A] transition-colors"
                            >
                              All Services
                              <ArrowUpRight className="w-3 h-3" />
                            </Link>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            {NAV_SERVICES.map((item) => {
                              const Icon = SERVICE_ICONS[item.icon];
                              return (
                                <Link
                                  key={item.name}
                                  href={item.href}
                                  onClick={() => setIsServicesOpen(false)}
                                  className="group/item flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-900/[0.03] border border-transparent hover:border-slate-900/[0.08] transition-all"
                                >
                                  <IconVessel tone="sapphire" size="sm" className="mt-0.5">
                                    <Icon className="w-4 h-4" />
                                  </IconVessel>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[13px] font-semibold text-[#0F172A] group-hover/item:text-cyan-700 transition-colors flex items-center justify-between gap-1">
                                      <span className="truncate">{item.name}</span>
                                      <ArrowUpRight className="w-3 h-3 shrink-0 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                                    </span>
                                    <span className="block text-[11px] text-[#475569] mt-0.5 leading-snug line-clamp-1">
                                      {item.desc}
                                    </span>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>

                        {/* AI Platform Column */}
                        <div className="col-span-4 p-5 bg-[#F8FAFC]/75 flex flex-col justify-between">
                          <div>
                            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-cyan-700 mb-3 pb-2.5 border-b border-slate-900/[0.08]">
                              Product Suite
                            </p>
                            <div className="space-y-1">
                              {PLATFORM_SHORTCUTS.map((tool) => (
                                <Link
                                  key={tool.href}
                                  href={tool.href}
                                  onClick={() => setIsServicesOpen(false)}
                                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/[0.03] text-xs font-medium text-[#334155] hover:text-[#0F172A] transition-colors"
                                >
                                  <StudioMark kind={tool.kind} className="w-5 h-5 shrink-0" />
                                  <span className="truncate">{tool.name}</span>
                                </Link>
                              ))}
                            </div>
                          </div>

                          <Link
                            href="/tools"
                            onClick={() => setIsServicesOpen(false)}
                            className="mt-4 pt-3 border-t border-slate-900/[0.08] text-[11px] font-semibold text-indigo-700 hover:text-[#0F172A] inline-flex items-center justify-between"
                          >
                            <span>Open AI Lab</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {NAV_LINKS.map((link) => {
              const isActive = pathname === link.href || pathname?.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.name}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3 lg:px-3.5 py-1.5 text-[13px] font-medium rounded-full whitespace-nowrap transition-all ${
                    isActive
                      ? 'text-[#0F172A] bg-white ring-1 ring-slate-900/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[#475569] hover:text-[#0F172A] hover:bg-slate-900/[0.03]'
                  }`}
                >
                  {link.name}
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <NavAuthButton />
            <Link
              href="/contact"
              className="aurora-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap"
            >
              <span>Start Project</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          className="lg:hidden text-[#0F172A] p-2 rounded-xl border border-slate-900/[0.1] bg-[#F8FAFC] hover:bg-slate-900/[0.05] transition-colors"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle mobile menu"
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-nav-drawer"
        >
          {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <AnimatePresence>
        {isMobileMenuOpen && <MobileNavDrawer onClose={() => setIsMobileMenuOpen(false)} />}
      </AnimatePresence>
    </motion.nav>
  );
};

export default Navbar;
