// Precision Enterprise Obsidian canvas — subtle architectural grid + GPU-friendly atmospheric horizon
const Background3D = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#04060C]"
    >
      {/* Overhead sapphire-indigo architectural crown */}
      <div
        className="absolute -top-56 left-1/2 -translate-x-1/2 w-[1440px] h-[780px]"
        style={{
          background:
            'radial-gradient(ellipse 58% 52% at 50% 10%, rgba(59,130,246,0.22), rgba(99,102,241,0.12) 42%, rgba(4,6,12,0) 76%)',
        }}
      />

      {/* Fine top specular beam */}
      <div
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[820px] h-[2px] opacity-70"
        style={{
          background:
            'linear-gradient(90deg, transparent, rgba(56,189,248,0.65), rgba(129,140,248,0.75), rgba(244,114,182,0.5), transparent)',
        }}
      />

      {/* Secondary violet right wash */}
      <div
        className="absolute top-[8%] -right-44 w-[900px] h-[760px]"
        style={{
          background:
            'radial-gradient(ellipse 50% 50% at 62% 40%, rgba(139,92,246,0.16), rgba(236,72,153,0.08) 42%, rgba(4,6,12,0) 74%)',
        }}
      />

      {/* Secondary cyan left wash */}
      <div
        className="absolute top-[24%] -left-48 w-[840px] h-[720px]"
        style={{
          background:
            'radial-gradient(ellipse 54% 50% at 40% 44%, rgba(34,211,238,0.14), rgba(16,185,129,0.05) 45%, rgba(4,6,12,0) 74%)',
        }}
      />

      {/* Precision dual-axis enterprise grid */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(148,163,184,0.065) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.065) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 88% 68% at 50% 0%, #000 26%, transparent 96%)',
          WebkitMaskImage: 'radial-gradient(ellipse 88% 68% at 50% 0%, #000 26%, transparent 96%)',
        }}
      />

      {/* Lower horizon wash */}
      <div
        className="absolute bottom-[-180px] left-1/2 -translate-x-1/2 w-[1320px] h-[540px]"
        style={{
          background:
            'radial-gradient(ellipse 58% 50% at 50% 78%, rgba(79,70,229,0.14), rgba(56,189,248,0.05) 44%, rgba(4,6,12,0) 76%)',
        }}
      />
    </div>
  );
};

export default Background3D;
