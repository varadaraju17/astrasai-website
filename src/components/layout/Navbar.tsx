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
          ? 'bg-[#04060C]/95 backdrop-blur-2xl border-b border-white/[0.09] py-2.5 shadow-[0_14px_45px_rgba(0,0,0,0.72)]'
          : 'bg-[#04060C]/65 backdrop-blur-xl border-b border-white/[0.05] py-3.5'
      }`}
    >
      <div className="container-width flex items-center justify-between gap-4">
        {/* Brand Lockup */}
        <Link href="/" className="group flex items-center gap-2.5 focus:outline-none shrink-0">
          <div className="relative w-9 h-9 rounded-xl p-[1px] bg-gradient-to-br from-cyan-400/50 via-indigo-400/35 to-fuchsia-400/40 shadow-[0_0_20px_rgba(99,102,241,0.22)]">
            <div className="w-full h-full rounded-[11px] bg-[#070B16] flex items-center justify-center p-1">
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
            <span className="font-bold tracking-[0.04em] text-[17px] text-[#F8FAFC]">
              ASTRAS<span className="aurora-text">AI</span>
            </span>
            <span className="text-[9px] font-mono uppercase tracking-[0.22em] text-[#94A3B8] mt-0.5 hidden sm:block">
              Enterprise Suite
            </span>
          </div>
        </Link>

        {/* Desktop Glass Rail */}
        <div className="hidden md:flex items-center gap-3.5">
          <div className="relative flex items-center rounded-full border border-white/[0.1] bg-[#090D19]/90 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_8px_30px_rgba(0,0,0,0.4)] backdrop-blur-xl">
            <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
              <button
                type="button"
                onClick={() => setIsServicesOpen((prev) => !prev)}
                className={`px-3.5 py-1.5 text-[13px] font-medium transition-all flex items-center gap-1 rounded-full ${
                  isServicesOpen || pathname?.startsWith('/services')
                    ? 'text-[#F8FAFC] bg-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-[#94A3B8] hover:text-[#F5F7FB] hover:bg-white/[0.05]'
                }`}
                aria-expanded={isServicesOpen}
                aria-controls="desktop-services-menu"
              >
                <span>Services</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    isServicesOpen ? 'rotate-180 text-cyan-300' : 'text-[#94A3B8]'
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
                        <div className="col-span-8 p-5 border-r border-white/[0.07]">
                          <div className="flex items-center justify-between mb-3.5 pb-2.5 border-b border-white/[0.07]">
                            <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#93C5FD]">
                              Brahmastra AI Solutions
                            </span>
                            <Link
                              href="/services"
                              onClick={() => setIsServicesOpen(false)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-white transition-colors"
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
                                  className="group/item flex items-start gap-3 p-2.5 rounded-xl hover:bg-white/[0.04] border border-transparent hover:border-white/[0.08] transition-all"
                                >
                                  <IconVessel tone="sapphire" size="sm" className="mt-0.5">
                                    <Icon className="w-4 h-4" />
                                  </IconVessel>
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[13px] font-semibold text-[#F5F7FB] group-hover/item:text-cyan-200 transition-colors flex items-center justify-between gap-1">
                                      <span className="truncate">{item.name}</span>
                                      <ArrowUpRight className="w-3 h-3 shrink-0 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                                    </span>
                                    <span className="block text-[11px] text-[#94A3B8] mt-0.5 leading-snug line-clamp-1">
                                      {item.desc}
                                    </span>
                                  </div>
                                </Link>
                              );
                            })}
                          </div>
                        </div>

                        {/* AI Platform Column */}
                        <div className="col-span-4 p-5 bg-[#050811]/75 flex flex-col justify-between">
                          <div>
                            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-cyan-300 mb-3 pb-2.5 border-b border-white/[0.07]">
                              Product Suite
                            </p>
                            <div className="space-y-1">
                              {PLATFORM_SHORTCUTS.map((tool) => (
                                <Link
                                  key={tool.href}
                                  href={tool.href}
                                  onClick={() => setIsServicesOpen(false)}
                                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.05] text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors"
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
                            className="mt-4 pt-3 border-t border-white/[0.07] text-[11px] font-semibold text-indigo-300 hover:text-white inline-flex items-center justify-between"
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
                  className={`px-3.5 py-1.5 text-[13px] font-medium rounded-full transition-all ${
                    isActive
                      ? 'text-[#F8FAFC] bg-gradient-to-r from-cyan-500/20 via-indigo-500/25 to-violet-500/20 ring-1 ring-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                      : 'text-[#94A3B8] hover:text-[#F5F7FB] hover:bg-white/[0.05]'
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
          className="md:hidden text-[#F5F7FB] p-2 rounded-xl border border-white/[0.1] bg-[#090D19] hover:bg-white/[0.06] transition-colors"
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
