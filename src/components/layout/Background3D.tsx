// Teal Architectural Glass atmospheric canvas with subtle blueprint grid
const Background3D = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden canvas-teal"
    >
      <div className="absolute inset-0 grid-blueprint opacity-80" />
    </div>
  );
};

export default Background3D;
