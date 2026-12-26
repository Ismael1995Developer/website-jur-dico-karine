export default function HeroSection() {
  return (
    <section
      className="relative text-white py-20 overflow-hidden"
      style={{ backgroundColor: "#8B0000" }}
    >
      {/* Overlay */}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: "rgba(148, 2, 2, 0.6)" }}
      ></div>

      {/* Content */}
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <h1 className="text-4xl md:text-5xl font-bold mb-6">Quem Somos</h1>
          <p className="text-xl text-neutral-light max-w-3xl mx-auto">
            Conheça a história e a missão da Dra. Karine Paulino, uma advogada
            dedicada à defesa dos direitos dos seus clientes.
          </p>
        </div>
      </div>
    </section>
  );
}
