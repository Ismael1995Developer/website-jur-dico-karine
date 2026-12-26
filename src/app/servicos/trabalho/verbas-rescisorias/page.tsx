import { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { ROTULO_AGENDAR } from "@/config/cta";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  DollarSign,
  Calculator,
  FileText,
  CheckCircle,
  Clock,
  Shield,
} from "lucide-react";
import Link from "next/link";

import { env } from "@/config/env";
import Breadcrumbs from "@/components/Breadcrumbs";
import CalculadoraVerbas from "@/components/CalculadoraVerbas";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Verbas Rescisórias - Dra. Karine Paulino",
    description:
      "Reclamações relacionadas ao não pagamento de direitos no momento da demissão, como saldo de salário, férias, 13°, FGTS e aviso-prévio.",
    keywords:
      "verbas rescisórias, saldo salário, férias proporcionais, 13º salário, FGTS, aviso prévio, demissão",
    alternates: {
      canonical: `${env.SITE_URL}/servicos/trabalho/verbas-rescisorias`,
    },
  };
}

export default function VerbasRescisoriasPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    {
      name: "Verbas Rescisórias",
      url: "/servicos/trabalho/verbas-rescisorias",
    },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-indigo-600 via-indigo-700 to-indigo-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 !text-white border-white/30 hover:bg-white/30">
                Direito Trabalhista
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Verbas Rescisórias
              </h1>
              <p className="text-xl text-indigo-100 mb-8 leading-relaxed">
                Reclamações relacionadas ao não pagamento de direitos no momento
                da demissão, como saldo de salário, férias, 13°, FGTS e
                aviso-prévio. Receba o que é seu!
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/agendamento">
                  <Button
                    size="lg"
                    className="bg-white text-indigo-800 hover:bg-indigo-50 font-semibold"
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
                      <DollarSign className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Seus Direitos
                    </h3>
                    <p className="text-sm text-indigo-100">
                      Garantidos por lei
                    </p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Calculator className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Cálculo Preciso
                    </h3>
                    <p className="text-sm text-indigo-100">
                      De todas as verbas
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Types of Severance Pay */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de verbas rescisórias
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Direitos que devem ser pagos na rescisão do contrato de trabalho
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <DollarSign className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Saldo de Salário
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Valor referente aos dias trabalhados no mês da rescisão,
                  calculado proporcionalmente.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Férias Proporcionais
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Valor das férias proporcionais ao tempo trabalhado no período
                  aquisitivo, incluindo 1/3 constitucional.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                  <FileText className="w-6 h-6 text-purple-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  13º Salário Proporcional
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Valor do décimo terceiro salário proporcional aos meses
                  trabalhados no ano da rescisão.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-orange-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">FGTS</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Fundo de Garantia do Tempo de Serviço depositado durante todo
                  o período de trabalho.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                  <DollarSign className="w-6 h-6 text-white" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Multa de 40% do FGTS
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Multa de 40% sobre o saldo do FGTS em caso de demissão sem
                  justa causa.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-yellow-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Aviso Prévio
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Valor do aviso prévio trabalhado ou indenizado, conforme a
                  opção escolhida pelo empregador.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Additional Rights */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Outros direitos rescisórios
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Direitos adicionais que podem ser devidos na rescisão
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center mb-4">
                    <Calculator className="w-6 h-6 text-indigo-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Horas Extras
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Pagamento de horas extras trabalhadas e não pagas, com
                    adicional de 50% sobre a hora normal.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <Clock className="w-6 h-6 text-blue-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Adicional Noturno
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Adicional de 20% sobre as horas trabalhadas entre 22h e 5h,
                    quando aplicável.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                    <DollarSign className="w-6 h-6 text-green-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Comissões e Gratificações
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Valores de comissões, gratificações e outras verbas
                    variáveis devidas no período.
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
                  <CardTitle className="text-xl text-gray-900">
                    Insalubridade e Periculosidade
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Adicionais por insalubridade ou periculosidade, quando o
                    trabalho é realizado em condições especiais.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                    <FileText className="w-6 h-6 text-orange-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Rescisão Indireta
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Quando o empregado pede demissão por justa causa do
                    empregador, tendo direito a todas as verbas.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <CheckCircle className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Danos Morais
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Indenização por danos morais causados por demissão
                    discriminatória ou outras violações.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Process */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Como funciona nosso atendimento
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Processo para garantir o recebimento de todas as verbas devidas
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-indigo-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                1
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Análise da Rescisão
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Verificação da documentação e cálculo de todas as verbas
                rescisórias devidas.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-indigo-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                2
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Cálculo Detalhado
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Elaboração de cálculo completo com todos os direitos
                trabalhistas e extras devidos.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-indigo-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                3
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Ação Judicial
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Ingresso com reclamação trabalhista para cobrança das verbas não
                pagas.
              </p>
            </div>

            <div className="text-center">
              <div className="w-16 h-16 bg-indigo-600 text-white rounded-full flex items-center justify-center mx-auto mb-6 text-2xl font-bold">
                4
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-4">
                Recebimento
              </h3>
              <p className="text-gray-600 leading-relaxed">
                Recebimento das verbas através de acordo ou execução da
                sentença.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Calculadora (antes ficava na Home) */}
      <div id="calculadora">
        <CalculadoraVerbas />
      </div>

      {/* CTA Section */}
      <section className="py-20 bg-indigo-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Não recebeu suas verbas rescisórias?
          </h2>
          <p className="text-xl text-indigo-100 mb-8">
            O prazo para reclamar direitos trabalhistas é de até 2 anos após o
            fim do contrato. Em um atendimento, avaliamos os documentos da sua
            rescisão e explicamos os caminhos possíveis.
          </p>
          <Link href="/agendamento">
            <Button
              size="lg"
              className="bg-white text-indigo-800 hover:bg-indigo-50 font-semibold px-8 py-4"
            >
              Agendar atendimento
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
