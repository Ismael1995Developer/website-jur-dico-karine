import { Metadata } from "next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Shield,
  Clock,
  Users,
  FileText,
  CheckCircle,
  Scale,
} from "lucide-react";
import Breadcrumbs from "@/components/Breadcrumbs";
import { BotaoAgendar, BotaoWhatsApp } from "@/components/ui/BotoesContato";
import RodapeServico from "@/components/sections/RodapeServico";
import { IMAGEM_SOCIAL_POR_AREA, metadadosDePagina } from "@/lib/seo-pagina";

export const metadata: Metadata = metadadosDePagina(
  "/servicos/penal/habeas-corpus",
  {
    title: "Habeas Corpus - Dra. Karine Paulino",
    description:
      "Remédio constitucional para proteção da liberdade de locomoção em casos de prisão ilegal ou ameaça de prisão. Orientação sobre o cabimento do pedido.",
    keywords:
      "habeas corpus, liberdade locomoção, prisão ilegal, remédio constitucional, defesa criminal",
  },
  IMAGEM_SOCIAL_POR_AREA.penal,
);

export default function HabeasCorpusPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Penal", url: "/servicos/penal" },
    { name: "Habeas Corpus", url: "/servicos/penal/habeas-corpus" },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-primary via-primary to-primary-dark text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <span className="mb-4 inline-flex rounded-full border border-neutral-white/40 bg-black/10 px-3 py-1 text-sm text-neutral-white">
                Direito Penal/Criminal
              </span>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Habeas Corpus
              </h1>
              <p className="text-xl text-neutral-white/90 mb-8 leading-relaxed">
                Remédio constitucional para proteção da liberdade de locomoção
                em casos de prisão ilegal ou ameaça de prisão. Orientação
                jurídica sobre o cabimento do pedido.
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <BotaoWhatsApp
                  tom="sobre-escuro"
                  peso="principal"
                  location="service_hero_penal"
                />
                <BotaoAgendar
                  tom="sobre-escuro"
                  peso="secundario"
                  location="service_hero_penal"
                />
              </div>
            </div>
            <div className="relative">
              <div className="bg-white/10 backdrop-blur-sm rounded-3xl p-8 border border-white/20">
                <div className="grid grid-cols-2 gap-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Shield className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Atuação Ágil
                    </h3>
                    <p className="text-sm text-neutral-white/90">
                      Em defesa da liberdade
                    </p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Clock className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Atendimento Ágil
                    </h3>
                    <p className="text-sm text-neutral-white/90">
                      Em horário comercial
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What is Habeas Corpus */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              O que é Habeas Corpus?
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Garantia constitucional fundamental para proteger a liberdade de
              ir e vir
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-primary" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Proteção da Liberdade
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Garantia constitucional que protege o direito fundamental de
                  ir e vir, impedindo prisões ilegais ou arbitrárias.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                  <Scale className="w-6 h-6 text-primary" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Remédio Constitucional
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Instrumento jurídico previsto na Constituição Federal para
                  garantir direitos fundamentais violados.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-primary" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Processo Rápido
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Tramitação prioritária nos tribunais, com decisão em tempo
                  hábil para proteger a liberdade do cidadão.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Types of Habeas Corpus */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de Habeas Corpus
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Conheça as diferentes modalidades de habeas corpus
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="space-y-8">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Habeas Corpus Liberatório
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed mb-4">
                    Para revogar prisão já decretada ou em execução, quando
                    ilegal ou abusiva.
                  </CardDescription>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Prisão em flagrante ilegal
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Prisão preventiva abusiva
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Prisão temporária irregular
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                    <FileText className="w-6 h-6 text-primary" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Habeas Corpus Preventivo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed mb-4">
                    Para evitar prisão quando há ameaça de violação à liberdade
                    de locomoção.
                  </CardDescription>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Ameaça de prisão ilegal
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Constrangimento ilegal
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Violação de domicílio
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-8">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                    <Clock className="w-6 h-6 text-primary" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Habeas Corpus de Ofício
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed mb-4">
                    Quando o juiz identifica ilegalidade na prisão e concede
                    habeas corpus sem necessidade de petição.
                  </CardDescription>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Prisão flagrantemente ilegal
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Vício formal evidente
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Violação de direito fundamental
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-neutral-cream rounded-lg flex items-center justify-center mb-4">
                    <Shield className="w-6 h-6 text-primary" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Habeas Corpus Traslado
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed mb-4">
                    Para transferir processo para outra comarca quando há risco
                    de parcialidade do juiz.
                  </CardDescription>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Suspeição do juiz
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Imparcialidade comprometida
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CheckCircle className="w-4 h-4 text-primary" />
                      <span className="text-sm text-gray-600">
                        Conveniência processual
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Emergency Process */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Processo de urgência
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Como funciona o atendimento para habeas corpus
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Primeiro Contato
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Primeiro contato via WhatsApp ou telefone para avaliação
                imediata do caso.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Análise do Caso
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Avaliação jurídica rápida para identificar a ilegalidade e
                fundamentar o pedido.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Elaboração do Pedido
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Redação e protocolo imediato do habeas corpus com fundamentação
                jurídica sólida.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-primary text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                4
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Acompanhamento
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Monitoramento do processo até a decisão final e liberação do
                cliente.
              </p>
            </div>
          </div>
        </div>
      </section>
      <RodapeServico
        area="penal"
        titulo="Quer orientação sobre habeas corpus?"
      />
    </div>
  );
}
