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
  Sparkles,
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
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'bg-[#05070E]/95 backdrop-blur-2xl border-b border-white/[0.08] py-3 shadow-[0_12px_40px_rgba(0,0,0,0.65)]'
          : 'bg-[#05070E]/75 backdrop-blur-xl border-b border-white/[0.05] py-4'
      }`}
    >
      <div className="container-width flex items-center justify-between">
        {/* Brand */}
        <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
          <div className="relative w-9 h-9">
            <Image
              src="/logo.webp"
              alt="Astras AI Logo"
              title="Astras AI Logo"
              width={36}
              height={36}
              priority
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-bold tracking-[0.04em] text-[18px] text-[#F5F7FB]">
            ASTRAS<span className="aurora-text">AI</span>
          </span>
        </Link>

        {/* Desktop Pill Nav */}
        <div className="hidden md:flex items-center gap-4">
          <div className="relative flex items-center rounded-full border border-white/[0.09] bg-[#0B101C]/90 p-1 backdrop-blur-md">
            <div onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
              <button
                type="button"
                onClick={() => setIsServicesOpen((prev) => !prev)}
                className={`px-4 py-1.5 text-[13px] font-medium transition-colors flex items-center gap-1 rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[#60A5FA]/70 ${
                  isServicesOpen || pathname?.startsWith('/services')
                    ? 'text-[#F8FAFC] bg-white/[0.1]'
                    : 'text-[#94A3B8] hover:text-[#F5F7FB] hover:bg-white/[0.05]'
                }`}
                aria-expanded={isServicesOpen}
                aria-controls="desktop-services-menu"
              >
                <span>Services</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    isServicesOpen ? 'rotate-180 text-[#60A5FA]' : 'text-[#94A3B8]'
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
                    className="absolute right-0 top-full pt-3.5 z-50"
                  >
                    <div className="relative w-[560px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0B101C] border border-white/[0.12] p-5 shadow-[0_32px_90px_rgba(0,0,0,0.95),0_0_0_1px_rgba(59,130,246,0.12)] text-left overflow-hidden">
                      {/* Multi-color aurora top highlight line */}
                      <div className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] aurora-top-line" />

                      <div className="flex items-center justify-between mb-3.5 pb-3 border-b border-white/[0.08]">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
                          <span className="text-[11px] font-mono font-semibold uppercase tracking-[0.16em] text-[#93C5FD]">
                            Brahmastra AI Systems
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#94A3B8] tracking-wider">
                          ENTERPRISE SUITE
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {NAV_SERVICES.map((item) => {
                          const Icon = SERVICE_ICONS[item.icon];
                          return (
                            <Link
                              key={item.name}
                              href={item.href}
                              onClick={() => setIsServicesOpen(false)}
                              className="group/item flex items-start gap-3 p-2.5 rounded-xl hover:bg-[#121A30] border border-transparent hover:border-white/[0.07] transition-all"
                            >
                              <div className="w-8 h-8 rounded-lg bg-[#121A30] border border-white/[0.07] group-hover/item:bg-[#3B82F6]/20 group-hover/item:border-[#60A5FA]/40 flex items-center justify-center shrink-0 mt-0.5 transition-colors">
                                <Icon className="w-4 h-4 text-[#60A5FA]" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <span className="text-[13px] font-semibold text-[#F5F7FB] group-hover/item:text-[#93C5FD] transition-colors flex items-center justify-between gap-1">
                                  <span className="truncate">{item.name}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                                </span>
                                <span className="block text-[11px] text-[#94A3B8] mt-0.5 leading-snug">
                                  {item.desc}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      {/* Footer quick bar */}
                      <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
                        <span className="text-[11px] text-[#94A3B8]">
                          Also explore{' '}
                          <span className="text-[#CBD5E1] font-medium">Sudarshana Chakra</span>{' '}
                          career &amp; academic programs
                        </span>
                        <Link
                          href="/services"
                          onClick={() => setIsServicesOpen(false)}
                          className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
                        >
                          All Services
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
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
                  className={`px-4 py-1.5 text-[13px] font-medium rounded-full transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#60A5FA]/70 ${
                    isActive
                      ? 'text-[#F8FAFC] bg-gradient-to-r from-cyan-500/20 via-indigo-500/20 to-violet-500/20 ring-1 ring-white/[0.12]'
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
              className="aurora-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full"
            >
              <span>Start Project</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          className="md:hidden text-[#F5F7FB] p-2 rounded-lg hover:bg-white/[0.06] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#60A5FA]/70"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle mobile menu"
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-nav-drawer"
        >
          {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {isMobileMenuOpen && <MobileNavDrawer onClose={() => setIsMobileMenuOpen(false)} />}
      </AnimatePresence>
    </motion.nav>
  );
};

export default Navbar;
