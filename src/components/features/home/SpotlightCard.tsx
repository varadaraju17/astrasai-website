'use client';

import React, { useState } from 'react';

export default function SpotlightCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const [hover, setHover] = useState(false);

  return (
    <div
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        setPos({
          x: ((e.clientX - rect.left) / rect.width) * 100,
          y: ((e.clientY - rect.top) / rect.height) * 100,
        });
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={`relative overflow-hidden transition-all duration-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_50px_-18px_rgba(15,23,42,0.08)] hover:border-slate-900/[0.14] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_26px_70px_-20px_rgba(59,130,246,0.22)] ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: hover ? 1 : 0,
          background: `radial-gradient(440px circle at ${pos.x}% ${pos.y}%, rgba(99, 102, 241, 0.16), rgba(34, 211, 238, 0.10) 35%, rgba(236, 72, 153, 0.08) 55%, transparent 72%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-px aurora-top-line transition-opacity duration-300"
        style={{ opacity: hover ? 0.85 : 0.25 }}
      />
      {children}
    </div>
  );
}
