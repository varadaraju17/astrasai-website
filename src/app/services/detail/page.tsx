'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Zap, Sparkles } from 'lucide-react';
import { businessServices, individualServices } from '@/data/servicesCatalog';
import { motion } from 'framer-motion';

const ServiceDetailContent = () => {
  const searchParams = useSearchParams();
  const id = searchParams.get('id');

  interface DetailView {
    id: string;
    title: string;
    tagline: string;
    image: string;
    iconName?: string;
    description: string;
    longDescription?: string;
    features?: string[];
    benefits?: string[];
  }

  let subService: DetailView | undefined = undefined;

  const mainService =
    businessServices.find((s) => s.id === id) || individualServices.find((s) => s.id === id);

  if (mainService) {
    subService = {
      id: mainService.id,
      title: mainService.title,
      tagline: mainService.benefit,
      image: mainService.image,
      iconName: mainService.iconName,
      description: mainService.desc,
      longDescription: mainService.details.extendedDesc,
      features: mainService.details.features,
      benefits: mainService.subServices?.map((s) => s.title),
    };
  } else {
    for (const service of businessServices) {
      const found = service.subServices?.find((sub) => sub.id === id);
      if (found) {
        subService = found;
        break;
      }
    }
    if (!subService) {
      for (const service of individualServices) {
        const found = service.subServices?.find((sub) => sub.id === id);
        if (found) {
          subService = found;
          break;
        }
      }
    }
  }

  if (!subService) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#F5F7FB]">
        <div className="text-center space-y-4">
          <h1 className="text-3xl font-bold">Service Not Found</h1>
          <Link href="/services" className="text-[#60A5FA] hover:underline text-sm">
            Return to Services →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#F5F7FB] pt-28 pb-24 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[540px] opacity-[0.16]"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 50% 10%, rgba(59,130,246,0.55), transparent 78%)',
          filter: 'blur(80px)',
        }}
      />

      <div className="container-width relative z-10">
        <Link
          href="/services"
          className="inline-flex items-center gap-2 text-sm text-[#94A3B8] hover:text-[#F5F7FB] mb-8 transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back to Services
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-start">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col gap-7"
          >
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0B101C] border border-[#3B82F6]/30 text-[#93C5FD] text-xs font-mono uppercase tracking-wider mb-5">
                <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
                {subService.tagline}
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold text-[#F5F7FB] tracking-[-0.03em] mb-5 leading-tight">
                {subService.title}
              </h1>
              <p className="text-base sm:text-lg text-[#94A3B8] leading-relaxed">
                {subService.description}
              </p>
            </div>

            {subService.longDescription && (
              <div className="bg-[#0B101C] border border-white/[0.08] p-7 rounded-[22px]">
                <h3 className="text-lg font-bold text-[#F5F7FB] mb-3 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#60A5FA]" />
                  Overview
                </h3>
                <p className="text-sm text-[#94A3B8] leading-relaxed">
                  {subService.longDescription}
                </p>
              </div>
            )}

            {subService.benefits && (
              <div className="bg-[#0B101C] border border-white/[0.08] p-7 rounded-[22px]">
                <h3 className="text-lg font-bold text-[#F5F7FB] mb-5">Key Capabilities</h3>
                <ul className="space-y-3">
                  {subService.benefits.map((benefit: string, index: number) => (
                    <li key={index} className="flex items-start gap-3 text-sm text-[#CBD5E1]">
                      <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {subService.features && (
              <div className="bg-[#0B101C] border border-white/[0.08] p-7 rounded-[22px]">
                <h3 className="text-lg font-bold text-[#F5F7FB] mb-5">Features</h3>
                <ul className="grid grid-cols-1 gap-3">
                  {subService.features.map((feature: string, index: number) => (
                    <li
                      key={index}
                      className="flex items-center gap-3 text-sm text-[#CBD5E1] bg-[#05070E]/70 p-3.5 rounded-xl border border-white/[0.06]"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/contact"
                className="aurora-btn px-7 py-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-2"
              >
                Get Started <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="px-7 py-3.5 rounded-full border border-white/[0.14] bg-[#0B101C] hover:border-[#60A5FA]/50 text-[#F5F7FB] text-sm font-medium transition-colors"
              >
                View Pricing
              </Link>
            </div>
          </motion.div>

          {/* Right Sticky Visual */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:sticky lg:top-28"
          >
            <div className="relative aspect-[4/3] w-full rounded-[26px] overflow-hidden bg-[#0B101C] border border-white/[0.1] shadow-[0_30px_90px_rgba(0,0,0,0.65)]">
              <Image
                src={subService.image}
                alt={subService.title}
                fill
                className="object-cover saturate-[0.82]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B101C]/80 via-transparent to-transparent" />
              <div className="absolute bottom-5 right-5 px-4 py-2 bg-[#05070E]/80 backdrop-blur-xl border border-white/[0.12] rounded-full text-xs text-[#BFDBFE] font-medium flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>AI Enhanced</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

export default function ServiceDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-[#94A3B8] text-sm">
          Loading...
        </div>
      }
    >
      <ServiceDetailContent />
    </Suspense>
  );
}
