import { Metadata } from "next";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Heart, Shield, Users, CheckCircle, FileText } from "lucide-react";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "BPC/LOAS - Benefício de Prestação Continuada - Dra. Karine Paulino",
  description:
    "Assessoria para acesso ao benefício assistencial BPC/LOAS para idosos e pessoas com deficiência em situação de vulnerabilidade social.",
  keywords:
    "BPC, LOAS, benefício assistencial, idosos, deficientes, vulnerabilidade social",
};

export default function BPCLOASPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Previdenciário", url: "/servicos/previdenciario" },
    { name: "BPC/LOAS", url: "/servicos/previdenciario/bpc-loas" },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-pink-600 via-pink-700 to-pink-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 text-white border-white/30 hover:bg-white/30">
                Direito Previdenciário
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                BPC/LOAS - Benefício de Prestação Continuada
              </h1>
              <p className="text-xl text-pink-100 mb-8 leading-relaxed">
                Assessoria para acesso ao benefício assistencial destinado a
                idosos e pessoas com deficiência em situação de vulnerabilidade
                social. Garanta seus direitos.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/agendamento">
                  <Button
                    size="lg"
                    className="bg-white text-pink-700 hover:bg-pink-50 font-semibold"
                  >
                    Agendar atendimento
                  </Button>
                </Link>
              </div>
            </div>
            <div className="relative">
              <div className="bg-white/10 backdrop-blur-sm rounded-3xl p-8 border border-white/20">
                <div className="grid grid-cols-2 gap-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Heart className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">Idosos</h3>
                    <p className="text-sm text-pink-100">65+ anos</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Shield className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Deficientes
                    </h3>
                    <p className="text-sm text-pink-100">Qualquer idade</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What is BPC */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              O que é o BPC/LOAS?
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Benefício assistencial que garante um salário mínimo mensal para
              pessoas em situação de vulnerabilidade
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-white" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Para Idosos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Pessoas com 65 anos ou mais que comprovem renda familiar per
                  capita inferior a 1/4 do salário mínimo.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Para Deficientes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Pessoas com deficiência de qualquer idade que impedem a
                  participação plena na sociedade.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <CheckCircle className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Sem Carência
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Não é necessário ter contribuído para o INSS. É um benefício
                  assistencial pago pelo governo federal.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Requirements */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Requisitos para solicitar
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Condições necessárias para ter direito ao benefício
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Requisitos Gerais
              </h3>
              <div className="space-y-6">
                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Renda Familiar
                    </h4>
                    <p className="text-gray-600">
                      Renda per capita inferior a 1/4 do salário mínimo vigente
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Nacionalidade
                    </h4>
                    <p className="text-gray-600">
                      Ser brasileiro nato ou naturalizado ou português com
                      residência no Brasil
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Residência
                    </h4>
                    <p className="text-gray-600">
                      Residir no território nacional há pelo menos 2 anos
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Documentação Necessária
              </h3>
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <FileText className="w-6 h-6 text-white mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Documentos Pessoais
                    </h4>
                    <p className="text-gray-600">
                      CPF, RG, comprovante de residência
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <FileText className="w-6 h-6 text-white mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Comprovantes de Renda
                    </h4>
                    <p className="text-gray-600">
                      Declaração de imposto de renda, comprovantes de renda da
                      família
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <FileText className="w-6 h-6 text-white mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Para Deficientes
                    </h4>
                    <p className="text-gray-600">
                      Laudos médicos, exames, relatórios de perícia médica
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <FileText className="w-6 h-6 text-white mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Composição Familiar
                    </h4>
                    <p className="text-gray-600">
                      Documentos de todos os membros da família
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Como solicitar o benefício
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Processo passo a passo para conseguir seu BPC/LOAS
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-pink-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Análise do Caso
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Verificação dos requisitos e documentação necessária para o
                benefício.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-pink-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Coleta de Documentos
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Organização de toda documentação necessária para o processo.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-pink-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Protocolo no INSS
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Entrega da documentação e protocolo da solicitação do benefício.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-pink-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                4
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Acompanhamento
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Monitoramento do processo até a concessão do benefício.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-pink-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Precisa de ajuda com o BPC/LOAS?
          </h2>
          <p className="text-xl text-pink-100 mb-8">
            Orientamos sobre os documentos necessários e acompanhamos o pedido
            em cada etapa, com informação clara sobre o andamento.
          </p>
          <Link href="/agendamento">
            <Button
              size="lg"
              className="bg-white text-pink-700 hover:bg-pink-50 font-semibold px-8 py-4"
            >
              Agendar atendimento
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
