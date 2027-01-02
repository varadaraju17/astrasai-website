'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight, ChevronDown, ChevronRight } from 'lucide-react';
import { NAV_LINKS, NAV_SERVICES } from '@/data/navData';
import NavAuthButton from '@/components/features/auth/NavAuthButton';

export default function MobileNavDrawer({ onClose }: { onClose: () => void }) {
  const [servicesOpen, setServicesOpen] = useState(false);

  return (
    <motion.div
      id="mobile-nav-drawer"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.16 }}
      className="lg:hidden absolute top-full left-3 right-3 mt-2 rounded-2xl porcelain-sky backdrop-blur-xl max-h-[78vh] overflow-y-auto shadow-[0_24px_56px_-18px_rgba(15,23,42,0.25)] dark:shadow-[0_28px_64px_-16px_rgba(0,0,0,0.65)] z-50"
    >
      <div className="p-4 flex flex-col space-y-1.5">
        <button
          type="button"
          onClick={() => setServicesOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-[#ECF6F9] p-2.5 rounded-xl hover:bg-white/90 dark:hover:bg-[#143947] transition-colors"
        >
          <span>Services</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              servicesOpen ? 'rotate-180 text-sky-600 dark:text-[#22D3EE]' : 'text-slate-400'
            }`}
          />
        </button>

        {servicesOpen && (
          <div className="pl-3.5 border-l border-sky-200 dark:border-[#22D3EE]/30 ml-3 space-y-0.5 flex flex-col">
            {NAV_SERVICES.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => {
                  onClose();
                  setServicesOpen(false);
                }}
                className="text-xs font-medium text-slate-600 hover:text-sky-700 hover:bg-white/80 dark:text-[#CBE0E7] dark:hover:text-[#67E8F9] dark:hover:bg-[#143947] py-2 px-2.5 rounded-lg transition-colors"
              >
                {item.name}
              </Link>
            ))}
            <Link
              href="/services"
              onClick={() => {
                onClose();
                setServicesOpen(false);
              }}
              className="text-xs font-semibold text-sky-700 dark:text-[#67E8F9] py-2 px-2.5"
            >
              View All Services →
            </Link>
          </div>
        )}

        <Link
          href="/workspace"
          onClick={onClose}
          className="flex items-center justify-between text-sm font-semibold text-[#0C7C92] dark:text-[#22D3EE] p-2.5 rounded-xl bg-[#0C7C92]/[0.07] dark:bg-[#22D3EE]/10 border border-[#0C7C92]/20 dark:border-[#22D3EE]/25 transition-colors"
        >
          <span>Open Workspace OS</span>
          <ChevronRight size={15} />
        </Link>

        {NAV_LINKS.map((link) => (
          <Link
            key={link.name}
            href={link.href}
            onClick={onClose}
            className="flex items-center justify-between text-sm font-medium text-slate-800 hover:text-sky-700 p-2.5 rounded-xl hover:bg-white/90 dark:text-[#ECF6F9] dark:hover:text-[#67E8F9] dark:hover:bg-[#143947] transition-colors"
          >
            {link.name}
            <ChevronRight size={15} className="text-slate-400 dark:text-[#7FA0AD]" />
          </Link>
        ))}

        <div className="pt-2 border-t border-slate-200/70 dark:border-white/10">
          <NavAuthButton onClick={onClose} />
        </div>

        <Link
          href="/contact"
          onClick={onClose}
          className="btn-petrol mt-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl text-sm font-semibold"
        >
          <span>Start Project</span>
          <ArrowUpRight className="w-4 h-4 text-[#6DE4F2] dark:text-[#06161D]" />
        </Link>
      </div>
    </motion.div>
  );
}
