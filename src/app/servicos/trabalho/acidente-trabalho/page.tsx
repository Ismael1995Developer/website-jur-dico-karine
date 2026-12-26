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
import { CheckCircle, Clock, Shield, Users } from "lucide-react";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Acidente de Trabalho e Doença Ocupacional - Dra. Karine Paulino",
  description:
    "Atuante em acidentes de trabalho e doenças ocupacionais. Reparação de danos físicos, psicológicos e financeiros. Consulta via WhatsApp.",
  keywords:
    "acidente trabalho, doença ocupacional, reparação danos, benefícios previdenciários",
};

export default function AcidenteTrabalhoPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    {
      name: "Acidente de Trabalho",
      url: "/servicos/trabalho/acidente-trabalho",
    },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-blue-600 via-blue-700 to-blue-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 !text-white border-white/30 hover:bg-white/30">
                Direito Trabalhista
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Acidente de Trabalho e Doença Ocupacional
              </h1>
              <p className="text-xl text-blue-100 mb-8 leading-relaxed">
                Reparação completa de danos físicos, psicológicos e financeiros
                decorrentes de acidentes de trabalho e doenças ocupacionais.
                Garantimos seus direitos e benefícios.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href="/agendamento"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    size="lg"
                    className="bg-white text-blue-800 hover:bg-blue-50 font-semibold"
                  >
                    Agendar Consulta
                  </Button>
                </Link>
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
                      Proteção Total
                    </h3>
                    <p className="text-sm text-blue-100">Direitos garantidos</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Clock className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Atendimento Rápido
                    </h3>
                    <p className="text-sm text-blue-100">24h para urgências</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What We Cover */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              O que cobrimos
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Atendimento dedicado em todos os tipos de acidentes de trabalho e
              doenças ocupacionais
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-white" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Acidentes de Trabalho
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Lesões corporais, fraturas, cortes, queimaduras e outros danos
                  físicos ocorridos durante o exercício da atividade laboral.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Doenças Ocupacionais
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  LER/DORT, surdez ocupacional, doenças pulmonares e outras
                  condições desenvolvidas pelo trabalho.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <CheckCircle className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Benefícios Previdenciários
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Auxílio-acidente, aposentadoria por invalidez, auxílio-doença
                  e outros benefícios do INSS.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Process Steps */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Como funciona nosso atendimento
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Processo simples e eficiente para garantir seus direitos
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Consulta Inicial
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Análise detalhada do caso, documentação e estratégia jurídica
                personalizada.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Coleta de Provas
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Organização de documentos, perícias médicas e outras evidências
                necessárias.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Ação Judicial
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Ingresso com processo para reparação de danos e garantia de
                benefícios.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-blue-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                4
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Acompanhamento
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Monitoramento do processo até a obtenção do resultado favorável.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-blue-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Precisa de ajuda com acidente de trabalho?
          </h2>
          <p className="text-xl text-blue-100 mb-8">
            Não perca tempo! Quanto antes buscarmos seus direitos, melhor será o
            resultado.
          </p>
          <Link href="/agendamento" target="_blank" rel="noopener noreferrer">
            <Button
              size="lg"
              className="bg-white text-blue-800 hover:bg-blue-50 font-semibold px-8 py-4"
            >
              Agendar Consulta
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
