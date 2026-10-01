"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import Link from "next/link";
import { useBehaviorTracking } from "@/components/BehaviorIntelligenceProvider";
import { BrDateInput } from "@/components/ui/BrDateInput";

interface CalculadoraData {
  salario: number;
  dataAdmissao: string;
  dataDemissao: string;
  avisoPrevio: boolean;
  feriasVencidas: number;
  decimoTerceiro: number;
  multaFGTS: boolean;
}

export default function CalculadoraVerbas() {
  const { trackCalculator, updateUserData } = useBehaviorTracking();
  const [dados, setDados] = useState<CalculadoraData>({
    salario: 0,
    dataAdmissao: "",
    dataDemissao: "",
    avisoPrevio: false,
    feriasVencidas: 0,
    decimoTerceiro: 0,
    multaFGTS: false,
  });

  const [resultado, setResultado] = useState<{
    tempoTrabalho: number;
    salarioProporcional: number;
    feriasProporcionais: number;
    decimoTerceiroProporcional: number;
    fgts: number;
    multaFGTSValor: number;
    avisoPrevioValor: number;
    feriasVencidasValor: number;
    decimoTerceiroVencidoValor: number;
    total: number;
  } | null>(null);

  // Estados para o modal
  const [showModal, setShowModal] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [aceitaLGPD, setAceitaLGPD] = useState(false);
  const [emailError, setEmailError] = useState("");

  // Validação de e-mail
  const validarEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setEmail(value);

    if (value && !validarEmail(value)) {
      setEmailError("Por favor, insira um e-mail válido");
    } else {
      setEmailError("");
    }
  };

  const handleCalcularClick = () => {
    // Validar campos obrigatórios do formulário
    if (!dados.salario || !dados.dataAdmissao || !dados.dataDemissao) {
      alert("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    // Abrir modal para coletar nome e e-mail
    setShowModal(true);
  };

  const handleCalcularComDados = () => {
    // Validar nome e e-mail
    if (!nome.trim()) {
      alert("Por favor, informe seu nome.");
      return;
    }

    if (!email.trim()) {
      alert("Por favor, informe seu e-mail.");
      return;
    }

    if (!validarEmail(email)) {
      setEmailError("Por favor, insira um e-mail válido");
      return;
    }

    if (!aceitaLGPD) {
      alert("É necessário aceitar a política de privacidade para continuar.");
      return;
    }

    // Fechar modal e calcular
    setShowModal(false);
    calcularVerbas();

    // Atualizar dados do usuário no sistema de tracking
    updateUserData({
      name: nome,
      email: email,
      consent: aceitaLGPD,
    });
  };

  const calcularVerbas = () => {
    const {
      salario,
      dataAdmissao,
      dataDemissao,
      avisoPrevio,
      feriasVencidas,
      decimoTerceiro,
      multaFGTS,
    } = dados;

    if (!salario || !dataAdmissao || !dataDemissao) {
      alert("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    const inicio = new Date(dataAdmissao);
    const fim = new Date(dataDemissao);
    const tempoTrabalho = Math.ceil(
      (fim.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24 * 30),
    );

    // Cálculos básicos
    const salarioProporcional = salario;
    const feriasProporcionais = (salario / 12) * (tempoTrabalho / 12);
    const decimoTerceiroProporcional = (salario / 12) * (tempoTrabalho / 12);
    const fgts = salario * 0.08 * tempoTrabalho;
    const multaFGTSValor = multaFGTS ? fgts * 0.4 : 0;
    const avisoPrevioValor = avisoPrevio ? salario : 0;
    const feriasVencidasValor = feriasVencidas * salario;
    const decimoTerceiroVencidoValor = decimoTerceiro * (salario / 12);

    const total =
      salarioProporcional +
      feriasProporcionais +
      decimoTerceiroProporcional +
      fgts +
      multaFGTSValor +
      avisoPrevioValor +
      feriasVencidasValor +
      decimoTerceiroVencidoValor;

    // Rastrear uso da calculadora
    trackCalculator({
      inputs: {
        salario,
        dataAdmissao,
        dataDemissao,
        avisoPrevio,
        feriasVencidas,
        decimoTerceiro,
        multaFGTS,
      },
      result: {
        tempoTrabalho,
        total,
      },
    });

    setResultado({
      tempoTrabalho,
      salarioProporcional,
      feriasProporcionais,
      decimoTerceiroProporcional,
      fgts,
      multaFGTSValor,
      avisoPrevioValor,
      feriasVencidasValor,
      decimoTerceiroVencidoValor,
      total,
    });
  };

  const formatarMoeda = (valor: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(valor);
  };

  return (
    <>
      <section className="py-24 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-primary-dark mb-6">
              Calculadora de Verbas Rescisórias
            </h2>
            <p className="text-lg sm:text-xl text-gray-600 max-w-3xl mx-auto leading-relaxed">
              Calcule suas verbas rescisórias de forma rápida. Esta ferramenta é
              apenas para estimativa. Para um cálculo preciso, consulte um
              advogado especializado.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Formulário */}
            <div className="bg-neutral-cream rounded-2xl p-8">
              <h2 className="text-2xl font-bold text-primary-dark mb-6">
                Dados do Trabalhador
              </h2>

              <div className="space-y-6">
                <div>
                  <label
                    htmlFor="salario"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Salário Atual *
                  </label>
                  <input
                    id="salario"
                    type="number"
                    value={dados.salario}
                    onChange={(e) =>
                      setDados({ ...dados, salario: Number(e.target.value) })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    placeholder="Ex: 3000"
                    aria-label="Digite o salário atual"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dataAdmissao"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Data de Admissão *
                  </label>
                  <BrDateInput
                    id="dataAdmissao"
                    value={dados.dataAdmissao}
                    onChange={(value) =>
                      setDados({ ...dados, dataAdmissao: value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    aria-label="Selecione a data de admissão"
                  />
                </div>

                <div>
                  <label
                    htmlFor="dataDemissao"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Data de Demissão *
                  </label>
                  <BrDateInput
                    id="dataDemissao"
                    value={dados.dataDemissao}
                    onChange={(value) =>
                      setDados({ ...dados, dataDemissao: value })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    aria-label="Selecione a data de demissão"
                  />
                </div>

                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="avisoPrevio"
                    checked={dados.avisoPrevio}
                    onChange={(e) =>
                      setDados({ ...dados, avisoPrevio: e.target.checked })
                    }
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                  <label
                    htmlFor="avisoPrevio"
                    className="text-sm font-semibold text-gray-700"
                  >
                    Aviso prévio trabalhado
                  </label>
                </div>

                <div>
                  <label
                    htmlFor="feriasVencidas"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    Férias Vencidas (períodos)
                  </label>
                  <input
                    id="feriasVencidas"
                    type="number"
                    value={dados.feriasVencidas}
                    onChange={(e) =>
                      setDados({
                        ...dados,
                        feriasVencidas: Number(e.target.value),
                      })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    placeholder="Ex: 2"
                    aria-label="Digite o número de períodos de férias vencidas"
                  />
                </div>

                <div>
                  <label
                    htmlFor="decimoTerceiro"
                    className="block text-sm font-semibold text-gray-700 mb-2"
                  >
                    13º Salário Vencido (períodos)
                  </label>
                  <input
                    id="decimoTerceiro"
                    type="number"
                    value={dados.decimoTerceiro}
                    onChange={(e) =>
                      setDados({
                        ...dados,
                        decimoTerceiro: Number(e.target.value),
                      })
                    }
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                    placeholder="Ex: 1"
                    aria-label="Digite o número de períodos de 13º salário vencido"
                  />
                </div>

                <div className="flex items-center space-x-3">
                  <input
                    type="checkbox"
                    id="multaFGTS"
                    checked={dados.multaFGTS}
                    onChange={(e) =>
                      setDados({ ...dados, multaFGTS: e.target.checked })
                    }
                    className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded"
                  />
                  <label
                    htmlFor="multaFGTS"
                    className="text-sm font-semibold text-gray-700"
                  >
                    Demissão sem justa causa (multa FGTS)
                  </label>
                </div>

                <button
                  onClick={handleCalcularClick}
                  className="w-full bg-primary text-white py-4 px-6 rounded-xl font-bold text-lg hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1"
                  aria-label="Calcular verbas rescisórias com os dados fornecidos"
                >
                  Calcular Verbas
                </button>
              </div>
            </div>

            {/* Resultado */}
            <div className="bg-primary text-white rounded-2xl p-8">
              <h2 className="text-2xl font-bold mb-6 text-white">
                Resultado do Cálculo
              </h2>

              {resultado ? (
                <div className="space-y-4">
                  <div className="bg-white/10 rounded-lg p-4">
                    <div className="text-sm text-white mb-1">
                      Tempo de Trabalho
                    </div>
                    <div className="text-xl font-bold text-white">
                      {resultado.tempoTrabalho} meses
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex justify-between">
                      <span className="text-white">Salário Proporcional:</span>
                      <span className="font-semibold text-white">
                        {formatarMoeda(resultado.salarioProporcional)}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-white">Férias Proporcionais:</span>
                      <span className="font-semibold text-white">
                        {formatarMoeda(resultado.feriasProporcionais)}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-white">
                        13º Salário Proporcional:
                      </span>
                      <span className="font-semibold text-white">
                        {formatarMoeda(resultado.decimoTerceiroProporcional)}
                      </span>
                    </div>

                    <div className="flex justify-between">
                      <span className="text-white">FGTS:</span>
                      <span className="font-semibold text-white">
                        {formatarMoeda(resultado.fgts)}
                      </span>
                    </div>

                    {resultado.multaFGTSValor > 0 && (
                      <div className="flex justify-between">
                        <span className="text-white">Multa FGTS (40%):</span>
                        <span className="font-semibold text-white">
                          {formatarMoeda(resultado.multaFGTSValor)}
                        </span>
                      </div>
                    )}

                    {resultado.avisoPrevioValor > 0 && (
                      <div className="flex justify-between">
                        <span className="text-white">Aviso Prévio:</span>
                        <span className="font-semibold text-white">
                          {formatarMoeda(resultado.avisoPrevioValor)}
                        </span>
                      </div>
                    )}

                    {resultado.feriasVencidasValor > 0 && (
                      <div className="flex justify-between">
                        <span className="text-white">Férias Vencidas:</span>
                        <span className="font-semibold text-white">
                          {formatarMoeda(resultado.feriasVencidasValor)}
                        </span>
                      </div>
                    )}

                    {resultado.decimoTerceiroVencidoValor > 0 && (
                      <div className="flex justify-between">
                        <span className="text-white">13º Vencido:</span>
                        <span className="font-semibold text-white">
                          {formatarMoeda(resultado.decimoTerceiroVencidoValor)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-white/20 pt-4 mt-6">
                    <div className="flex justify-between text-xl font-bold text-white">
                      <span className="text-white">TOTAL:</span>
                      <span className="text-white">
                        {formatarMoeda(resultado.total)}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-12">
                  <div className="text-white text-lg">
                    Preencha os dados ao lado para calcular suas verbas
                    rescisórias
                  </div>
                </div>
              )}

              <div className="mt-8 p-4 bg-white/10 rounded-lg">
                <p className="text-sm text-white text-center">
                  ⚠️ Este cálculo é apenas uma estimativa. Para um cálculo
                  preciso e personalizado, consulte um advogado especializado.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Modal de Coleta de Dados */}
      <AnimatePresence>
        {showModal && (
          <>
            {/* Overlay */}
            <motion.div
              className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowModal(false)}
            >
              {/* Modal */}
              <motion.div
                className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 sm:p-8"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-2xl font-bold !text-gray-900">
                    Informações Necessárias
                  </h3>
                  <button
                    onClick={() => setShowModal(false)}
                    className="!text-gray-700 hover:!text-gray-900 transition-colors"
                    aria-label="Fechar modal"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>

                {/* Texto Explicativo */}
                <p className="!text-gray-900 mb-6 leading-relaxed">
                  Para calcular suas verbas rescisórias, é necessário informar
                  seu nome e e-mail. Seus dados estão protegidos conforme a LGPD
                  e nossa política de privacidade.
                </p>

                {/* Formulário */}
                <div className="space-y-4">
                  {/* Nome */}
                  <div>
                    <label
                      htmlFor="nome"
                      className="block text-sm font-semibold !text-gray-900 mb-2"
                    >
                      Nome Completo *
                    </label>
                    <input
                      id="nome"
                      type="text"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-400 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary focus:border-2 !text-gray-900 placeholder:!text-gray-500 bg-white"
                      placeholder="Digite seu nome completo"
                      aria-label="Digite seu nome completo"
                      required
                    />
                  </div>

                  {/* E-mail */}
                  <div>
                    <label
                      htmlFor="email"
                      className="block text-sm font-semibold !text-gray-900 mb-2"
                    >
                      E-mail *
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={handleEmailChange}
                      className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent !text-gray-900 placeholder:!text-gray-500 bg-white ${
                        emailError ? "border-red-700" : "border-gray-400"
                      }`}
                      placeholder="seu@email.com"
                      aria-label="Digite seu e-mail"
                      required
                    />
                    {emailError && (
                      <p className="mt-1 text-sm !text-red-800 font-semibold">
                        {emailError}
                      </p>
                    )}
                  </div>

                  {/* Checkbox LGPD */}
                  <div className="flex items-start space-x-3 pt-2">
                    <input
                      type="checkbox"
                      id="aceitaLGPD"
                      checked={aceitaLGPD}
                      onChange={(e) => setAceitaLGPD(e.target.checked)}
                      className="w-5 h-5 text-primary focus:ring-primary border-gray-300 rounded mt-1 flex-shrink-0"
                      required
                    />
                    <label
                      htmlFor="aceitaLGPD"
                      className="text-sm !text-gray-900 leading-relaxed"
                    >
                      Concordo com a{" "}
                      <Link
                        href="/politicas/privacidade"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="!text-gray-900 hover:!text-gray-700 underline font-semibold"
                        style={{ color: "#111827" }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Política de Privacidade
                      </Link>{" "}
                      e autorizo o tratamento dos meus dados pessoais conforme a
                      LGPD (Lei Geral de Proteção de Dados). *
                    </label>
                  </div>

                  {/* Botão Calcular */}
                  <button
                    onClick={handleCalcularComDados}
                    disabled={
                      !nome.trim() ||
                      !email.trim() ||
                      !aceitaLGPD ||
                      !!emailError
                    }
                    className="w-full bg-primary text-white py-4 px-6 rounded-xl font-bold text-lg hover:bg-primary-dark transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none mt-6"
                    aria-label="Calcular verbas rescisórias"
                  >
                    Calcular Verbas
                  </button>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
