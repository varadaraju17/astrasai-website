// Multi-color Aurora Obsidian ambient backdrop — GPU-friendly radial washes (zero blur filter cost)
const Background3D = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#05070E]"
    >
      {/* Primary electric sapphire overhead crown */}
      <div
        className="absolute -top-48 left-1/2 -translate-x-1/2 w-[1320px] h-[740px]"
        style={{
          background:
            'radial-gradient(ellipse 56% 52% at 50% 12%, rgba(59,130,246,0.22), rgba(99,102,241,0.12) 42%, rgba(5,7,14,0) 76%)',
        }}
      />

      {/* Aurora violet & magenta right wash */}
      <div
        className="absolute top-[6%] -right-40 w-[860px] h-[760px]"
        style={{
          background:
            'radial-gradient(ellipse 52% 52% at 65% 42%, rgba(168,85,247,0.18), rgba(236,72,153,0.10) 40%, rgba(5,7,14,0) 72%)',
        }}
      />

      {/* Aurora cyan & emerald left wash */}
      <div
        className="absolute top-[22%] -left-48 w-[820px] h-[700px]"
        style={{
          background:
            'radial-gradient(ellipse 54% 50% at 38% 45%, rgba(34,211,238,0.15), rgba(16,185,129,0.06) 44%, rgba(5,7,14,0) 74%)',
        }}
      />

      {/* Lower ambient violet-blue horizon glow */}
      <div
        className="absolute bottom-[-160px] left-1/2 -translate-x-1/2 w-[1280px] h-[560px]"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% 75%, rgba(99,102,241,0.14), rgba(236,72,153,0.06) 42%, rgba(5,7,14,0) 76%)',
        }}
      />

      {/* Crisp architectural dot matrix */}
      <div
        className="absolute inset-0 opacity-[0.16]"
        style={{
          backgroundImage: 'radial-gradient(rgba(165,180,252,0.38) 1px, transparent 1px)',
          backgroundSize: '34px 34px',
          maskImage: 'radial-gradient(ellipse 84% 62% at 50% 0%, #000 32%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 84% 62% at 50% 0%, #000 32%, transparent 100%)',
        }}
      />
    </div>
  );
};

export default Background3D;
