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
      className="lg:hidden absolute top-full left-3 right-3 mt-2 rounded-2xl porcelain-sky backdrop-blur-xl max-h-[78vh] overflow-y-auto shadow-[0_24px_56px_-18px_rgba(15,23,42,0.25)] z-50"
    >
      <div className="p-4 flex flex-col space-y-1.5">
        <button
          type="button"
          onClick={() => setServicesOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-sm font-semibold text-slate-900 p-2.5 rounded-xl hover:bg-white/90 transition-colors"
        >
          <span>Services</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              servicesOpen ? 'rotate-180 text-sky-600' : 'text-slate-400'
            }`}
          />
        </button>

        {servicesOpen && (
          <div className="pl-3.5 border-l border-sky-200 ml-3 space-y-0.5 flex flex-col">
            {NAV_SERVICES.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => {
                  onClose();
                  setServicesOpen(false);
                }}
                className="text-xs font-medium text-slate-600 hover:text-sky-700 hover:bg-white/80 py-2 px-2.5 rounded-lg transition-colors"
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
              className="text-xs font-semibold text-sky-700 py-2 px-2.5"
            >
              View All Services →
            </Link>
          </div>
        )}

        {NAV_LINKS.map((link) => (
          <Link
            key={link.name}
            href={link.href}
            onClick={onClose}
            className="flex items-center justify-between text-sm font-medium text-slate-800 hover:text-sky-700 p-2.5 rounded-xl hover:bg-white/90 transition-colors"
          >
            {link.name}
            <ChevronRight size={15} className="text-slate-400" />
          </Link>
        ))}

        <div className="pt-2 border-t border-slate-200/70">
          <NavAuthButton onClick={onClose} />
        </div>

        <Link
          href="/contact"
          onClick={onClose}
          className="btn-petrol mt-1 flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl text-sm font-semibold"
        >
          <span>Start Project</span>
          <ArrowUpRight className="w-4 h-4 text-[#6DE4F2]" />
        </Link>
      </div>
    </motion.div>
  );
}
