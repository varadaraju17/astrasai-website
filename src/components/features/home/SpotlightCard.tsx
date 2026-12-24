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
      className={`relative overflow-hidden transition-all duration-300 hover:border-white/[0.2] hover:shadow-[0_20px_60px_rgba(99,102,241,0.16)] ${className}`}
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
