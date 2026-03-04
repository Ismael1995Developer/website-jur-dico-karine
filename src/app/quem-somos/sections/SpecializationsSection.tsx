import Image from "next/image";
import {
  AgendarConsultaButton,
  NossosServicosButton,
} from "@/components/ui/buttons";

export default function SpecializationsSection() {
  return (
    <section className="py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
            Nossas Especializações
          </h2>
          <p className="text-xl text-gray-600">
            Áreas de atuação com foco em resultados
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center mb-4">
              <Image
                src="/icons/Direito-trabalhista.webp"
                alt="Direito do Trabalho"
                width={64}
                height={64}
                className="w-16 h-16 mr-4"
              />
              <h3 className="text-xl font-bold text-gray-900">
                Direito do Trabalho
              </h3>
            </div>
            <p className="text-gray-600 mb-4">
              Atuante em questões trabalhistas, rescisões, acidentes de trabalho
              e direitos do trabalhador.
              <br />
              <br />
            </p>
            <AgendarConsultaButton
              variant="primary"
              size="sm"
              href="/servicos/trabalho"
            />
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center mb-4">
              <Image
                src="/icons/Direito-familia.webp"
                alt="Direito de Família"
                width={64}
                height={64}
                className="w-16 h-16 mr-4"
              />
              <h3 className="text-xl font-bold text-gray-900">
                Direito de Família
              </h3>
            </div>
            <p className="text-gray-600 mb-4">
              Atendimento especializado em questões familiares, divórcios,
              pensão alimentícia e guarda de filhos.
            </p>
            <AgendarConsultaButton
              variant="primary"
              size="sm"
              href="/servicos/familia"
            />
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center mb-4">
              <Image
                src="/icons/Direito-Penal.webp"
                alt="Direito Criminal"
                width={64}
                height={64}
                className="w-16 h-16 mr-4"
              />
              <h3 className="text-xl font-bold text-gray-900">Direito Penal</h3>
            </div>
            <p className="text-gray-600 mb-4">
              Defesa criminal atuante, inquéritos policiais e processos
              criminais com foco na proteção dos direitos.
            </p>
            <AgendarConsultaButton
              variant="primary"
              size="sm"
              href="/servicos/penal"
            />
          </div>
        </div>

        {/* Call-to-Action Section */}
        <div className="text-center">
          <h3 className="text-2xl font-bold text-gray-900 mb-4">
            Precisa de Ajuda Jurídica?
          </h3>
          <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto">
            Entre em contato conosco e descubra como podemos ajudá-lo com sua
            questão jurídica.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <AgendarConsultaButton variant="primary" />
            <NossosServicosButton variant="secondary" />
          </div>
        </div>
      </div>
    </section>
  );
}
