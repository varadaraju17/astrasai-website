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
      className={`relative overflow-hidden transition-all duration-300 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] hover:border-sky-300 hover:shadow-[0_18px_38px_-20px_rgba(14,165,233,0.25)] ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{
          opacity: hover ? 1 : 0,
          background: `radial-gradient(440px circle at ${pos.x}% ${pos.y}%, rgba(14, 165, 233, 0.12), rgba(16, 185, 129, 0.08) 40%, rgba(245, 158, 11, 0.06) 62%, transparent 76%)`,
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
