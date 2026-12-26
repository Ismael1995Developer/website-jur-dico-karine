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
import { Heart, Users, Shield, Clock, CheckCircle, Scale } from "lucide-react";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Guarda e Convivência de Filhos - Dra. Karine Paulino",
  description:
    "Atuação em ações de guarda e regulamentação de visitas, com foco na proteção da criança e no equilíbrio entre os pais.",
  keywords:
    "guarda filhos, convivência, regulamentação visitas, proteção criança, direito família",
};

export default function GuardaConvivenciaPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito de Família", url: "/servicos/familia" },
    {
      name: "Guarda e Convivência",
      url: "/servicos/familia/guarda-convivencia",
    },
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
                Direito de Família
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Guarda e Convivência de Filhos
              </h1>
              <p className="text-xl text-pink-100 mb-8 leading-relaxed">
                Atuação em ações de guarda e regulamentação de visitas, com foco
                na proteção da criança e no equilíbrio entre os pais.
                Priorizamos sempre o melhor interesse do menor.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href="/agendamento"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    size="lg"
                    className="bg-white text-pink-800 hover:bg-pink-50 font-semibold border-2 border-white shadow-lg"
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
                      <Heart className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Melhor Interesse
                    </h3>
                    <p className="text-sm text-pink-100">Da criança</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Users className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">
                      Equilíbrio
                    </h3>
                    <p className="text-sm text-pink-100">Entre os pais</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Types of Custody */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Tipos de guarda
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Modalidades de guarda previstas na legislação brasileira
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Guarda Compartilhada
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Ambos os pais compartilham responsabilidades e decisões sobre
                  a vida do filho, mesmo com residências separadas. É a regra
                  geral.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <Heart className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Guarda Unilateral
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Um dos pais exerce a guarda sozinho, com direito de visita ao
                  outro genitor. Aplicada em casos específicos.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-purple-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Guarda Alternada
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  O filho reside alternadamente com cada genitor por períodos
                  determinados. Requer acordo entre as partes.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Nossos serviços
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Atendimento dedicado em questões de guarda e convivência familiar
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <Scale className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Ações de Guarda
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Processos para estabelecer, modificar ou revogar a guarda
                    dos filhos, sempre priorizando o melhor interesse da
                    criança.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                    <Clock className="w-6 h-6 text-blue-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Regulamentação de Visitas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Estabelecimento de horários, dias e formas de convivência
                    entre pais e filhos, respeitando a rotina da criança.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                    <Shield className="w-6 h-6 text-green-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Proteção da Criança
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Medidas protetivas quando há risco à integridade física ou
                    psicológica da criança, incluindo guarda provisória.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                    <Users className="w-6 h-6 text-purple-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Mediação Familiar
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Busca de acordos consensuais entre os pais para evitar
                    litígios e garantir uma convivência harmoniosa.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center mb-4">
                    <CheckCircle className="w-6 h-6 text-orange-600" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Modificação de Guarda
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Alteração da modalidade de guarda quando há mudança
                    significativa nas circunstâncias da família.
                  </CardDescription>
                </CardContent>
              </Card>

              <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
                <CardHeader>
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mb-4">
                    <Heart className="w-6 h-6 text-white" />
                  </div>
                  <CardTitle className="text-xl text-gray-900">
                    Alienação Parental
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-gray-600 leading-relaxed">
                    Combate à alienação parental, com medidas protetivas e
                    alteração de guarda quando necessário.
                  </CardDescription>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Best Interest */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Princípio do melhor interesse
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Critérios considerados para determinar a guarda mais adequada
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Fatores Considerados
              </h3>
              <div className="space-y-6">
                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Vínculo Afetivo
                    </h4>
                    <p className="text-gray-600">
                      Relacionamento emocional entre pais e filhos
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Capacidade de Cuidado
                    </h4>
                    <p className="text-gray-600">
                      Condições materiais e emocionais para cuidar da criança
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Estabilidade
                    </h4>
                    <p className="text-gray-600">
                      Ambiente estável para o desenvolvimento da criança
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Preferência da Criança
                    </h4>
                    <p className="text-gray-600">
                      Opinião considerada a partir dos 12 anos
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-2xl font-bold text-gray-900 mb-8">
                Direitos da Criança
              </h3>
              <div className="space-y-6">
                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Convivência Familiar
                    </h4>
                    <p className="text-gray-600">
                      Direito de conviver com ambos os pais
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Proteção Integral
                    </h4>
                    <p className="text-gray-600">
                      Proteção física, psicológica e moral
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Educação e Saúde
                    </h4>
                    <p className="text-gray-600">
                      Acesso à educação e cuidados médicos
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-4">
                  <CheckCircle className="w-6 h-6 text-green-600 mt-1 flex-shrink-0" />
                  <div>
                    <h4 className="text-lg font-semibold text-gray-900 mb-2">
                      Não Discriminação
                    </h4>
                    <p className="text-gray-600">
                      Tratamento igualitário independente do gênero
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-pink-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Precisa de ajuda com guarda dos filhos?
          </h2>
          <p className="text-xl text-pink-100 mb-8">
            Nossa experiência em direito de família garante que seus filhos
            tenham o melhor cuidado possível, sempre priorizando o bem-estar e
            desenvolvimento da criança.
          </p>
          <Link href="/agendamento" target="_blank" rel="noopener noreferrer">
            <Button
              size="lg"
              className="bg-white text-pink-800 hover:bg-pink-50 font-semibold px-8 py-4"
            >
              Agendar Consulta
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
