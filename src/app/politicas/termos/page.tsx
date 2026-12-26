import type { Metadata } from "next";
import { metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina("/politicas/termos", {
  title: "Termos de Uso - Dra. Karine Paulino",
  description:
    "Termos de uso do site da Dra. Karine Paulino - Advogada atuante em Direito do Trabalho, Família e Criminal.",
});

export default function TermsOfUse() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">
          Termos de Uso
        </h1>

        <div className="prose prose-lg max-w-none">
          <p className="text-gray-600 mb-6">
            Estes Termos de Uso regulam o uso do site da Dra. Karine Paulino. Ao
            acessar e utilizar este site, você concorda com os termos aqui
            estabelecidos.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            1. Aceitação dos Termos
          </h2>
          <p className="text-gray-600 mb-6">
            Ao acessar este site, você concorda em cumprir e estar vinculado a
            estes Termos de Uso e a todas as leis e regulamentos aplicáveis.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            2. Uso do Site
          </h2>
          <p className="text-gray-600 mb-6">
            Este site destina-se a fornecer informações sobre os serviços
            jurídicos oferecidos pela Dra. Karine Paulino. O conteúdo é
            fornecido apenas para fins informativos.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            3. Propriedade Intelectual
          </h2>
          <p className="text-gray-600 mb-6">
            Todo o conteúdo deste site, incluindo textos, imagens, logotipos e
            design, é propriedade da Dra. Karine Paulino e está protegido por
            leis de direitos autorais.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            4. Limitação de Responsabilidade
          </h2>
          <p className="text-gray-600 mb-6">
            A Dra. Karine Paulino não se responsabiliza por danos diretos ou
            indiretos decorrentes do uso deste site ou da impossibilidade de seu
            uso.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            5. Modificações
          </h2>
          <p className="text-gray-600 mb-6">
            Reservamo-nos o direito de modificar estes Termos de Uso a qualquer
            momento. As alterações entrarão em vigor imediatamente após sua
            publicação no site.
          </p>

          <h2 className="text-2xl font-bold text-gray-900 mb-4">6. Contato</h2>
          <p className="text-gray-600 mb-6">
            Para dúvidas sobre estes Termos de Uso, entre em contato conosco
            através do email: advkarinecorreia@gmail.com
          </p>
        </div>
      </div>
    </div>
  );
}
