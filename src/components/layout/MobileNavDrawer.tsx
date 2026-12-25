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
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="lg:hidden bg-white border-b border-slate-900/[0.08] max-h-[75vh] overflow-y-auto shadow-[0_24px_60px_rgba(15,23,42,0.08)]"
    >
      <div className="container-width py-5 flex flex-col space-y-2">
        <button
          type="button"
          onClick={() => setServicesOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-sm font-medium text-[#334155] p-2.5 rounded-xl hover:bg-slate-900/[0.03]"
        >
          <span>Services</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              servicesOpen ? 'rotate-180 text-[#2563EB]' : 'text-[#475569]'
            }`}
          />
        </button>

        {servicesOpen && (
          <div className="pl-4 border-l border-slate-900/[0.1] ml-3 space-y-1 flex flex-col">
            {NAV_SERVICES.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => {
                  onClose();
                  setServicesOpen(false);
                }}
                className="text-xs text-[#475569] hover:text-[#2563EB] py-2 px-2 rounded-lg"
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
              className="text-xs font-semibold text-[#2563EB] py-2 px-2"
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
            className="flex items-center justify-between text-sm font-medium text-[#334155] hover:text-[#2563EB] p-2.5 rounded-xl hover:bg-slate-900/[0.03]"
          >
            {link.name}
            <ChevronRight size={15} className="text-[#475569]" />
          </Link>
        ))}

        <div className="pt-2">
          <NavAuthButton onClick={onClose} />
        </div>

        <Link
          href="/contact"
          onClick={onClose}
          className="aurora-btn mt-2 flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold"
        >
          <span>Start Project</span>
          <ArrowUpRight className="w-4 h-4" />
        </Link>
      </div>
    </motion.div>
  );
}
