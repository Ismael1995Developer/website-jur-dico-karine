import Image from "next/image";
import Link from "next/link";
import { HORARIO_TEXTO } from "@/config/horario";
import {
  ANO_INICIO_ADVOCACIA,
  ESCRITORIO_ABERTURA,
  FORMACAO,
  FORMACAO_POS_TEXTO,
  OAB,
} from "@/data/escritorio";
import { AgendarConsultaButton } from "@/components/ui/buttons";

export default function AboutSection() {
  return (
    <section className="py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Dra. Karine Paulino
            </h2>
            <p className="text-lg text-gray-800 mb-6">
              Advogada ({OAB}) desde {ANO_INICIO_ADVOCACIA}, com escritório em
              Caxias do Sul desde {ESCRITORIO_ABERTURA.texto}, a Dra. Karine
              Paulino atua em Direito do Trabalho, Cível e Previdenciário.
              Graduada em {FORMACAO.graduacao} pela{" "}
              {FORMACAO.instituicaoGraduacao}. {FORMACAO_POS_TEXTO}.
            </p>
            <p className="text-lg text-gray-600 mb-6">
              Sua trajetória profissional é pautada pelo comprometimento com a
              excelência e pela dedicação em assegurar que os direitos de seus
              clientes sejam efetivamente respeitados e protegidos. A Dra.
              Karine compreende que cada caso possui suas particularidades,
              razão pela qual oferece atendimento individualizado e estratégias
              jurídicas personalizadas, buscando sempre a melhor solução com
              técnica, sensibilidade e ética.
            </p>
            <div className="grid grid-cols-2 gap-6 mb-8">
              <div className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">
                  {ANO_INICIO_ADVOCACIA}
                </div>
                <div className="text-sm text-gray-600">Início na advocacia</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">5</div>
                <div className="text-sm text-gray-600">Áreas de Atuação</div>
              </div>
              <div className="text-center">
                <div className="text-3xl font-bold text-primary mb-2">
                  OAB/RS
                </div>
                <div className="text-sm text-gray-600">Registro 137.760</div>
              </div>
              <div className="text-center">
                <div className="text-base font-bold text-primary mb-2">
                  {HORARIO_TEXTO}
                </div>
                <div className="text-sm text-gray-600">
                  Horário de atendimento
                </div>
              </div>
            </div>

            {/* Call-to-Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center sm:justify-start">
              <AgendarConsultaButton variant="primary" />
              <Link
                href="/servicos"
                className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-gray-300 px-8 py-3 text-lg font-semibold text-gray-900 no-underline hover:border-primary hover:text-primary"
              >
                Áreas de atuação
              </Link>
            </div>
          </div>
          <div className="relative">
            <Image
              src="/images/foto-aboout-hero.webp"
              alt="Dra. Karine Paulino - Advogada"
              width={500}
              height={600}
              className="w-full h-auto rounded-2xl shadow-xl"
            />
            <div className="absolute -bottom-6 -right-6 bg-primary text-white p-6 rounded-xl shadow-lg">
              <div className="text-2xl font-bold">OAB/RS</div>
              <div className="text-sm">137.760</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
