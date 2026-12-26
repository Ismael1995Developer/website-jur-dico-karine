"use client";

import Link from "next/link";
import { MapPin, ArrowRight, Scale } from "lucide-react";

export default function CidadesAtuacao() {
  const cidades = [
    {
      nome: "Caxias do Sul",
      slug: "caxias-do-sul",
      destaque: true,
      tipoDireito: "Direito Trabalhista",
      descricao:
        "Caxias do Sul é a maior cidade da Serra Gaúcha, com forte economia baseada em indústria metalúrgica, automotiva e comércio. Atuamos em rescisões, verbas rescisórias, horas extras e ações trabalhistas para trabalhadores e empresas da região.",
    },
    {
      nome: "Flores da Cunha",
      slug: "flores-da-cunha",
      destaque: false,
      tipoDireito: "Direito de Família",
      descricao:
        "Flores da Cunha possui forte tradição familiar e comunitária na Serra Gaúcha. Atuamos em divórcios, guarda de filhos, pensão alimentícia, inventários e questões de herança para famílias da região.",
    },
    {
      nome: "São Marcos",
      slug: "sao-marcos",
      destaque: false,
      tipoDireito: "Direito Criminal",
      descricao:
        "São Marcos é uma cidade em crescimento com comunidade ativa na Serra Gaúcha. Defendemos os direitos de pessoas investigadas ou acusadas, atuando em habeas corpus, medidas protetivas e defesa criminal.",
    },
    {
      nome: "Bento Gonçalves",
      slug: "bento-goncalves",
      destaque: false,
      tipoDireito: "Direito Civil",
      descricao:
        "Bento Gonçalves, capital brasileira do vinho, possui intensa atividade comercial e empresarial. Atuamos em contratos, cobranças de dívidas, indenizações por danos morais e defesa do consumidor.",
    },
    {
      nome: "Farroupilha",
      slug: "farroupilha",
      destaque: false,
      tipoDireito: "Direito Previdenciário",
      descricao:
        "Farroupilha possui forte setor industrial com muitos trabalhadores expostos a riscos. Auxiliamos na obtenção de aposentadorias, auxílio-doença, BPC/LOAS e ações contra o INSS para moradores da região.",
    },
    {
      nome: "Antônio Prado",
      slug: "antonio-prado",
      destaque: false,
      tipoDireito: "Direito Empresarial",
      descricao:
        "Antônio Prado possui importante atividade industrial e comercial na Serra Gaúcha. Atuamos em contratos empresariais, constituição de empresas, recuperação de crédito e consultoria jurídica preventiva.",
    },
    {
      nome: "Capão da Canoa",
      slug: "capao-da-canoa",
      destaque: false,
      tipoDireito: "Direito Trabalhista",
      descricao:
        "Capão da Canoa, no Litoral Norte gaúcho, tem forte sazonalidade e trabalho temporário. Atuamos em rescisões irregulares, verbas rescisórias, horas extras e direitos de trabalhadores da temporada.",
    },
    {
      nome: "São Sebastião do Caí",
      slug: "sao-sebastiao-do-cai",
      destaque: false,
      tipoDireito: "Direito de Família",
      descricao:
        "São Sebastião do Caí, no Vale do Caí, possui forte vida familiar e comunitária. Atuamos em divórcios, pensão alimentícia, guarda compartilhada, inventários e regularização de heranças.",
    },
    {
      nome: "Nova Petrópolis",
      slug: "nova-petropolis",
      destaque: false,
      tipoDireito: "Direito Criminal",
      descricao:
        "Nova Petrópolis, a Capital Nacional do Cooperativismo, tem forte tradição comunitária. Atuamos na defesa criminal, habeas corpus, medidas protetivas e acompanhamento de inquéritos policiais.",
    },
    {
      nome: "Garibaldi",
      slug: "garibaldi",
      destaque: false,
      tipoDireito: "Direito Civil",
      descricao:
        "Garibaldi, Capital Nacional do Espumante, tem intensa atividade comercial e industrial. Atuamos em cobranças de dívidas, contratos, indenizações por danos morais e defesa do consumidor.",
    },
    {
      nome: "Carlos Barbosa",
      slug: "carlos-barbosa",
      destaque: false,
      tipoDireito: "Direito Previdenciário",
      descricao:
        "Carlos Barbosa possui forte setor metalúrgico com trabalhadores expostos a riscos ocupacionais. Auxiliamos na obtenção de aposentadorias, benefícios por incapacidade e ações contra o INSS.",
    },
  ];

  return (
    <section
      className="py-16 bg-gradient-to-br from-gray-50 to-white"
      aria-label="Regiões de Atuação"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center justify-center p-2 bg-primary rounded-full mb-4">
            <MapPin className="w-6 h-6 text-white" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
            Atuação em Direito Trabalhista
          </h2>
          <p className="text-lg text-gray-600 max-w-3xl mx-auto">
            Atuação em Direito do Trabalho na Serra Gaúcha, Litoral Norte e
            região: atendimento online para as cidades atendidas e presencial no
            escritório em Caxias do Sul.
          </p>
        </div>

        {/* Grid de Cidades */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cidades.map((cidade) => (
            <div key={cidade.slug}>
              <Link
                href={`/atuacao/${cidade.slug}`}
                className={`block group relative overflow-hidden rounded-xl transition-all duration-300 hover:shadow-xl ${
                  cidade.destaque
                    ? "bg-gradient-to-br from-primary to-primary-dark text-white"
                    : "bg-white border-2 border-gray-200 hover:border-primary"
                }`}
              >
                <div className="p-6">
                  {/* Nome da Cidade */}
                  <h3
                    className={`text-lg font-bold mb-3 ${
                      cidade.destaque ? "text-white" : "text-gray-900"
                    }`}
                  >
                    {cidade.nome}
                  </h3>

                  {/* Descrição */}
                  {cidade.descricao && (
                    <p
                      className={`text-sm mb-4 leading-relaxed ${
                        cidade.destaque ? "text-white/90" : "text-gray-600"
                      }`}
                    >
                      {cidade.descricao}
                    </p>
                  )}

                  {/* Badge */}
                  <div className="inline-flex items-center text-xs font-medium px-2 py-1 rounded-full mb-4 bg-primary text-white">
                    <Scale className="w-3 h-3 mr-1" />
                    {cidade.tipoDireito || "Direito Trabalhista"}
                  </div>

                  {/* Link */}
                  <div
                    className={`flex items-center text-sm font-medium ${
                      cidade.destaque
                        ? "text-white"
                        : "text-primary group-hover:text-primary-dark"
                    }`}
                  >
                    Saiba mais
                    <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>

                {/* Decoração */}
                {cidade.destaque && (
                  <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -mr-10 -mt-10"></div>
                )}
              </Link>
            </div>
          ))}
        </div>

        {/* Footer da Seção */}
        <div className="text-center mt-10">
          <p className="text-sm text-gray-600">
            <strong className="text-gray-900">OAB/RS 137.760</strong> - Atuação
            ética e profissional em toda a região
          </p>
        </div>
      </div>
    </section>
  );
}
