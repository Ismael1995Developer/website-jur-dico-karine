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
  Building2,
  Users,
  FileText,
  Shield,
  TrendingUp,
  CheckCircle,
} from "lucide-react";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";

export const metadata: Metadata = {
  title: "Consultoria Trabalhista para Empresas - Dra. Karine Paulino",
  description:
    "Orientação preventiva para empregadores em questões de RH, contratos e prevenção de passivos trabalhistas.",
  keywords:
    "consultoria trabalhista, empresas, RH, contratos, prevenção passivos, empregadores",
};

export default function ConsultoriaEmpresasPage() {
  const breadcrumbItems = [
    { name: "Home", url: "/" },
    { name: "Serviços", url: "/servicos" },
    { name: "Direito do Trabalho", url: "/servicos/trabalho" },
    {
      name: "Consultoria para Empresas",
      url: "/servicos/trabalho/consultoria-empresas",
    },
  ];
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-white">
      <Breadcrumbs items={breadcrumbItems} />
      {/* Hero Section */}
      <section className="relative py-20 bg-gradient-to-r from-green-600 via-green-700 to-green-800 text-white overflow-hidden">
        <div className="absolute inset-0 bg-white/5"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <Badge className="mb-4 bg-white/20 !text-white border-white/30 hover:bg-white/30">
                Direito Trabalhista
              </Badge>
              <h1 className="text-4xl md:text-5xl font-bold mb-6 leading-tight">
                Consultoria Trabalhista para Empresas
              </h1>
              <p className="text-xl text-green-100 mb-8 leading-relaxed">
                Orientação preventiva para empregadores e gestores em questões
                de RH, contratos e prevenção de passivos trabalhistas. Proteja
                sua empresa com conhecimento jurídico.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link href="/agendamento">
                  <Button
                    size="lg"
                    className="bg-white text-green-500 hover:bg-green-100 font-semibold"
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
                      <Building2 className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">Empresas</h3>
                    <p className="text-sm text-green-100">Todos os portes</p>
                  </div>
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <TrendingUp className="w-8 h-8 text-white" />
                    </div>
                    <h3 className="font-semibold text-white mb-2">Prevenção</h3>
                    <p className="text-sm text-green-100">Evite passivos</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Nossos serviços de consultoria
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Soluções completas para gestão trabalhista da sua empresa
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <FileText className="w-6 h-6 text-blue-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Contratos de Trabalho
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Elaboração e revisão de contratos, aditivos, acordos coletivos
                  e políticas internas em conformidade com a legislação.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-green-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Gestão de RH
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Orientação em processos seletivos, demissões, férias, banco de
                  horas e outras questões do dia a dia.
                </CardDescription>
              </CardContent>
            </Card>

            <Card className="border-0 shadow-lg hover:shadow-xl transition-shadow duration-300">
              <CardHeader>
                <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                  <Shield className="w-6 h-6 text-purple-600" />
                </div>
                <CardTitle className="text-xl text-gray-900">
                  Prevenção de Passivos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-gray-600 leading-relaxed">
                  Auditoria trabalhista, compliance, treinamentos e
                  implementação de boas práticas para evitar processos.
                </CardDescription>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
              Benefícios da consultoria preventiva
            </h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">
              Invista na prevenção e proteja sua empresa de riscos trabalhistas
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Redução de Custos
                  </h3>
                  <p className="text-gray-600">
                    Evite multas, indenizações e processos trabalhistas
                    dispendiosos.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Conformidade Legal
                  </h3>
                  <p className="text-gray-600">
                    Mantenha-se sempre em conformidade com a legislação
                    trabalhista.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Paz de Espírito
                  </h3>
                  <p className="text-gray-600">
                    Gerencie sua empresa com tranquilidade e segurança jurídica.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Produtividade
                  </h3>
                  <p className="text-gray-600">
                    Funcionários motivados e ambiente de trabalho harmonioso.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Reputação
                  </h3>
                  <p className="text-gray-600">
                    Mantenha uma imagem positiva no mercado e entre
                    funcionários.
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-4">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                  <CheckCircle className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    Suporte Contínuo
                  </h3>
                  <p className="text-gray-600">
                    Acompanhamento permanente e suporte em questões
                    emergenciais.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-green-600">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-white mb-6">
            Proteja sua empresa hoje mesmo
          </h2>
          <p className="text-xl text-green-100 mb-8">
            Invista na prevenção e evite problemas futuros. Nossa consultoria
            pode salvar sua empresa de milhares em multas e processos.
          </p>
          <Link href="/agendamento">
            <Button
              size="lg"
              className="bg-white text-green-500 hover:bg-green-50 font-semibold px-8 py-4"
            >
              Agendar atendimento
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
