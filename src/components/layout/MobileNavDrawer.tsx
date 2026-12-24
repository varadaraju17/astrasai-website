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
      className="md:hidden bg-[#05070E] border-b border-white/[0.08] max-h-[75vh] overflow-y-auto shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
    >
      <div className="container-width py-5 flex flex-col space-y-2">
        <button
          type="button"
          onClick={() => setServicesOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-sm font-medium text-[#E2E8F0] p-2.5 rounded-xl hover:bg-white/[0.04]"
        >
          <span>Services</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              servicesOpen ? 'rotate-180 text-[#60A5FA]' : 'text-[#94A3B8]'
            }`}
          />
        </button>

        {servicesOpen && (
          <div className="pl-4 border-l border-white/[0.1] ml-3 space-y-1 flex flex-col">
            {NAV_SERVICES.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => {
                  onClose();
                  setServicesOpen(false);
                }}
                className="text-xs text-[#94A3B8] hover:text-[#60A5FA] py-2 px-2 rounded-lg"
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
              className="text-xs font-semibold text-[#60A5FA] py-2 px-2"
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
            className="flex items-center justify-between text-sm font-medium text-[#E2E8F0] hover:text-[#60A5FA] p-2.5 rounded-xl hover:bg-white/[0.04]"
          >
            {link.name}
            <ChevronRight size={15} className="text-[#94A3B8]" />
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
