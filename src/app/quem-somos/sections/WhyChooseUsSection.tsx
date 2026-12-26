export default function WhyChooseUsSection() {
  return (
    <section className="py-20 bg-primary text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Por Que Escolher Nossos Serviços?
          </h2>
          <p className="text-xl text-neutral-light">
            Diferenciais que fazem a diferença no seu caso jurídico
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="text-center">
            <div className="bg-secondary text-primary-dark w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              ✓
            </div>
            <h3 className="text-xl font-semibold mb-2">Consulta</h3>
            <p className="text-neutral-light">
              Primeira consulta para avaliar seu caso
            </p>
          </div>

          <div className="text-center">
            <div className="bg-secondary text-primary-dark w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              ⚡
            </div>
            <h3 className="text-xl font-semibold mb-2">Atendimento Rápido</h3>
            <p className="text-neutral-light">
              Resposta em até 24 horas para suas dúvidas
            </p>
          </div>

          <div className="text-center">
            <div className="bg-secondary text-primary-dark w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              🎯
            </div>
            <h3 className="text-xl font-semibold mb-2">
              Honorários Transparentes
            </h3>
            <p className="text-neutral-light">
              Valores combinados por escrito antes do início do trabalho,
              conforme a tabela de honorários da OAB/RS.
            </p>
          </div>

          <div className="text-center">
            <div className="bg-secondary text-primary-dark w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
              🔒
            </div>
            <h3 className="text-xl font-semibold mb-2">Confidencialidade</h3>
            <p className="text-neutral-light">
              Seus dados são tratados com total sigilo
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
