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
  Calendar,
  Clock,
  Shield,
  Users,
  CheckCircle,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Aposentadorias - Dra. Karine Paulino",
  description:
    "Assessoria completa para aposentadoria por tempo de contribuição, idade, invalidez, especial ou rural. Consulta via WhatsApp.",
  keywords:
    "aposentadoria, INSS, tempo contribuição, idade, invalidez, especial, rural",
};

export default function AposentadoriasPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito Previdenciário", url: "/servicos/previdenciario" },
    { name: "Aposentadorias", url: "/servicos/previdenciario/aposentadorias" },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-purple-600 via-purple-700 to-purple-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 text-white border-white/30 hover:bg-white/30">
                Direito Previdenciário
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Aposentadorias
              </h1>
              <p className="text-xl text-purple-100 mb-8 leading-relaxed">
                Assessoria completa para segurados do INSS que buscam
                aposentadoria por tempo de contribuição, idade, invalidez,
                especial ou rural. Orientação sobre seus direitos
                previdenciários.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/agendamento">
                  <Button
                    size="lg"
                    className="bg-white text-purple-700 hover:bg-purple-50 font-semibold"
                  >
                    Agendar atendimento
                  </Button>
                </Link>
                <Link
                  href="https://wa.me/5554992143922"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    variant="secondary"
                    size="lg"
                    className="border-white text-white hover:bg-white hover:text-purple-700"
                  >
                    Falar pelo WhatsApp
                  </Button>
                </Link>
              </div>
            </div>
            <div className="relative">
              <div className="bg-white/10 backdrop-blur-sm rounded-3xl p-8 border border-white/20">
                <div className="grid grid-cols-2 gap-6">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Calendar className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Tempo Contribuição
                    </h3>
                    <p className="text-sm text-purple-100">35/30 anos</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Clock className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">Por Idade</h3>
                    <p className="text-sm text-purple-100">65/62 anos</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Types of Retirement */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de aposentadoria
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Conheça as diferentes modalidades de aposentadoria disponíveis
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <Clock className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Por Tempo de Contribuição
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Homens: 35 anos | Mulheres: 30 anos. Não há idade mínima, mas
                  aplica-se fator previdenciário.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <Calendar className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Por Idade
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Homens: 65 anos | Mulheres: 62 anos. Exige 20 anos de
                  contribuição para homens e 15 para mulheres.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-white" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Por Invalidez
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Para segurados incapazes permanentemente para o trabalho.
                  Exige carência e perícia médica.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-orange-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Especial
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Para trabalhadores expostos a agentes nocivos. Tempos
                  reduzidos: 15, 20 ou 25 anos.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
                  <TrendingUp className="w-6 h-6 text-yellow-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">Rural</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Para trabalhadores rurais. Homens: 60 anos | Mulheres: 55
                  anos. Prova de atividade rural.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                  <CheckCircle className="w-6 h-6 text-purple-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Professor
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Para professores de ensino básico. Homens: 30 anos | Mulheres:
                  25 anos de efetivo exercício.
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
              Requisitos essenciais
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Documentação necessária para solicitar sua aposentadoria
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Documentos Básicos
              </h3>
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">CPF e RG</h4>
                    <p className="text-gray-600">
                      Documentos de identificação atualizados
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Carteira de Trabalho
                    </h4>
                    <p className="text-gray-600">
                      Com todas as anotações e registros
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Comprovantes de Contribuição
                    </h4>
                    <p className="text-gray-600">
                      GPS, carnês, guias de recolhimento
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Comprovante de Residência
                    </h4>
                    <p className="text-gray-600">
                      Conta de luz, água ou telefone
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Documentos Específicos
              </h3>
              <div className="space-y-4">
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Atividade Rural
                    </h4>
                    <p className="text-gray-600">
                      Contratos de arrendamento, declaração do sindicato
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">
                      Atividade Especial
                    </h4>
                    <p className="text-gray-600">
                      PPP, LTCAT, laudos periciais
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">Invalidez</h4>
                    <p className="text-gray-600">
                      Relatórios médicos, exames, perícias
                    </p>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="font-semibold text-gray-900">Professor</h4>
                    <p className="text-gray-600">
                      Declaração da escola, contrato de trabalho
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-purple-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Quer se aposentar? Vamos te ajudar!
          </h2>
          <p className="text-xl text-purple-100 mb-8">
            Avaliamos o seu histórico de contribuições e explicamos os caminhos
            possíveis para o seu pedido de aposentadoria.
          </p>
          <Link href="/agendamento">
            <Button
              size="lg"
              className="bg-white text-purple-700 hover:bg-purple-50 font-semibold px-8 py-4"
            >
              Agendar atendimento
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
