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
import {
  FileText,
  Edit,
  Scale,
  CheckCircle,
  Clock,
  Shield,
} from "lucide-react";
import Link from "next/link";
import { ROTULO_AGENDAR } from "@/config/cta";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Elaboração e Rescisão Contratual - Dra. Karine Paulino",
  description:
    "Assessoria na elaboração de contratos de trabalho e rescisões contratuais, garantindo segurança jurídica e proteção dos direitos.",
  keywords:
    "elaboração contratos, rescisão contratual, contrato trabalho, assessoria jurídica, direito trabalhista",
};

export default function ElaboracaoRescisaoContratualPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    {
      name: "Elaboração e Rescisão Contratual",
      url: "/servicos/trabalho/elaboracao-rescisao-contratual",
    },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-cyan-600 via-cyan-700 to-cyan-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 !text-white border-white/30 hover:bg-white/30">
                Direito Trabalhista
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Elaboração e Rescisão Contratual
              </h1>
              <p className="text-xl text-cyan-100 mb-8 leading-relaxed">
                Assessoria na elaboração de contratos de trabalho e rescisões
                contratuais, garantindo segurança jurídica e proteção dos
                direitos de empregadores e empregados.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/agendamento">
                  <Button
                    size="lg"
                    className="bg-white text-cyan-800 hover:bg-cyan-50 font-semibold"
                  >
                    {ROTULO_AGENDAR}
                  </Button>
                </Link>
              </div>
            </div>
            <div className="relative">
              <div className="bg-white/10 backdrop-blur-sm rounded-3xl p-8 border border-white/20">
                <div className="grid grid-cols-2 gap-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Edit className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Elaboração
                    </h3>
                    <p className="text-sm text-cyan-100">De contratos</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Scale className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">Rescisão</h3>
                    <p className="text-sm text-cyan-100">Segura e legal</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Types of Contracts */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de contratos de trabalho
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Elaboração de contratos adequados para cada modalidade de trabalho
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <FileText className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato por Tempo Determinado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Contrato com prazo estabelecido, máximo de 2 anos, com ou sem
                  cláusula de renovação.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato por Tempo Indeterminado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Contrato sem prazo estabelecido, forma mais comum de
                  contratação, com maior estabilidade.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-purple-600" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato de Experiência
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Período de experiência de até 90 dias, podendo ser prorrogado
                  uma vez por igual período.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                  <Edit className="w-6 h-6 text-orange-600" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato de Estágio
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Contrato específico para estudantes, com regras próprias e
                  limitações de carga horária.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                  <FileText className="w-6 h-6 text-white" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato de Trabalho Intermitente
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Modalidade onde o empregado presta serviços de forma
                  esporádica, com chamamentos.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
                  <Scale className="w-6 h-6 text-yellow-600" />
                </div>
                <CardTitle className="text-xl !text-primary">
                  Contrato de Teletrabalho
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="!text-primary leading-relaxed">
                  Contrato para trabalho remoto, com especificações sobre
                  equipamentos e controle de jornada.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Contract Termination */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de rescisão contratual
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Diferentes formas de encerramento do contrato de trabalho
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Demissão sem Justa Causa
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Demissão pelo empregador sem motivo justificado. O empregado
                    tem direito a todas as verbas rescisórias.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <Scale className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Demissão por Justa Causa
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Demissão por falta grave do empregado. Não há direito a
                    aviso prévio e algumas verbas.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <FileText className="w-6 h-6 text-blue-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Pedido de Demissão
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Demissão solicitada pelo empregado. Não há direito a aviso
                    prévio e multa do FGTS.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                    <Shield className="w-6 h-6 text-purple-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Rescisão Indireta
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Quando o empregado pede demissão por justa causa do
                    empregador. Tem direito a todas as verbas.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                    <Clock className="w-6 h-6 text-orange-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Término do Contrato
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Encerramento natural do contrato por prazo determinado ou
                    aposentadoria.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
                    <Edit className="w-6 h-6 text-yellow-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Rescisão por Acordo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Acordo entre empregador e empregado para encerramento do
                    contrato, com verbas negociadas.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Nossos serviços
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Assessoria completa em contratos e rescisões trabalhistas
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-cyan-100 rounded-lg flex items-center justify-center mb-4">
                    <Edit className="w-6 h-6 text-cyan-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Elaboração de Contratos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Criação de contratos de trabalho personalizados, adequados à
                    legislação vigente e às necessidades da empresa.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <FileText className="w-6 h-6 text-blue-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Revisão de Contratos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Análise e revisão de contratos existentes para adequação à
                    legislação e proteção dos direitos.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                    <Scale className="w-6 h-6 text-green-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Rescisão Segura
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Orientação para rescisões contratuais seguras, com cálculo
                    correto de todas as verbas devidas.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                    <CheckCircle className="w-6 h-6 text-purple-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Acordos Trabalhistas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Elaboração de acordos para rescisão consensual, com
                    benefícios para ambas as partes.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                    <Shield className="w-6 h-6 text-orange-600" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Consultoria Preventiva
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Orientação para evitar problemas trabalhistas e garantir
                    conformidade legal.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl !text-primary">
                    Defesa em Ações
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="!text-primary leading-relaxed">
                    Representação judicial em ações trabalhistas relacionadas a
                    contratos e rescisões.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-cyan-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Precisa de assessoria contratual?
          </h2>
          <p className="text-xl text-cyan-100 mb-8">
            Seja para elaborar contratos seguros ou para realizar rescisões
            adequadas, nossa experiência garante proteção jurídica completa para
            sua empresa ou seus direitos trabalhistas.
          </p>
          <Link href="/agendamento">
            <Button
              size="lg"
              className="bg-white text-cyan-800 hover:bg-cyan-50 font-semibold px-8 py-4"
            >
              Agendar atendimento
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
