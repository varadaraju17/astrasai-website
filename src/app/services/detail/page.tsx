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
      <div className="min-h-screen flex items-center justify-center text-[#0F172A]">
        <div className="text-center space-y-4">
          <h1 className="text-3xl font-bold">Service Not Found</h1>
          <Link href="/services" className="text-[#2563EB] hover:underline text-sm">
            Return to Services →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-[#0F172A] pt-28 pb-24 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 -translate-x-1/2 w-[1100px] h-[520px] opacity-60"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 45% 15%, rgba(14,165,233,0.14), rgba(16,185,129,0.08) 45%, rgba(245,158,11,0.06) 70%, transparent 82%)',
          filter: 'blur(60px)',
        }}
      />

      <div className="container-width relative z-10">
        <Link
          href="/services"
          className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900 mb-8 transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back to Services
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-start">
          {/* Left Content */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col gap-7"
          >
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 text-xs font-mono uppercase tracking-wider mb-5">
                <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                {subService.tagline}
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold text-[#07212B] tracking-[-0.03em] mb-5 leading-tight">
                {subService.title}
              </h1>
              <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                {subService.description}
              </p>
            </div>

            {subService.longDescription && (
              <div className="porcelain-sky p-7 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <Zap className="w-4 h-4 text-sky-600" />
                  Overview
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {subService.longDescription}
                </p>
              </div>
            )}

            {subService.benefits && (
              <div className="porcelain-mint p-7 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 mb-5">Key Capabilities</h3>
                <ul className="space-y-3">
                  {subService.benefits.map((benefit: string, index: number) => (
                    <li key={index} className="flex items-start gap-3 text-sm text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {subService.features && (
              <div className="porcelain-amber p-7 rounded-2xl">
                <h3 className="text-lg font-bold text-slate-900 mb-5">Features</h3>
                <ul className="grid grid-cols-1 gap-3">
                  {subService.features.map((feature: string, index: number) => (
                    <li
                      key={index}
                      className="flex items-center gap-3 text-sm text-slate-700 bg-white/90 p-3.5 rounded-xl border border-slate-200/80 shadow-sm"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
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
                className="px-7 py-3.5 rounded-full border border-slate-200/90 bg-white/90 hover:border-sky-300 text-slate-800 text-sm font-medium transition-colors shadow-sm"
              >
                View Pricing
              </Link>
            </div>
          </motion.div>

          {/* Right Sticky Visual */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:sticky lg:top-28"
          >
            <div className="relative aspect-[4/3] w-full rounded-3xl overflow-hidden porcelain-sky shadow-[0_22px_54px_-22px_rgba(15,23,42,0.18)]">
              <Image
                src={subService.image}
                alt={subService.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover saturate-[0.9]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-white/80 via-transparent to-transparent" />
              <div className="absolute bottom-5 right-5 px-4 py-2 bg-white/90 backdrop-blur-md border border-sky-200/80 rounded-full text-xs text-sky-700 font-semibold flex items-center gap-2 shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-sky-600" />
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
        <div className="min-h-screen flex items-center justify-center text-[#475569] text-sm">
          Loading...
        </div>
      }
    >
      <ServiceDetailContent />
    </Suspense>
  );
}
