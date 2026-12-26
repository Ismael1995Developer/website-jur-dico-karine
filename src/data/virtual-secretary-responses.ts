/**
 * Respostas automáticas da assistente virtual por tipo de caso
 * Usado no fluxo de dúvidas rápidas
 */

export const doubtResponses: Record<string, string> = {
  // Direito Trabalhista
  "verbas-rescisorias": `Quando há rescisão contratual, você pode ter direito a:

• Aviso prévio trabalhado ou indenizado
• Saldo de salário
• Férias proporcionais + 1/3
• 13º salário proporcional
• Multa de 40% sobre o saldo do FGTS
• Saque do FGTS
• Seguro-desemprego (se demissão sem justa causa)

Esses valores podem variar conforme o tempo de trabalho e o tipo de rescisão.`,

  "demissao-injusta": `Quando a demissão é sem justa causa, o trabalhador pode ter direito a:

• Aviso prévio trabalhado ou indenizado
• Multa de 40% do FGTS
• Saque do FGTS
• Seguro-desemprego
• Férias e 13º proporcionais
• Saldo de salário

Se você foi demitido sem justa causa, é importante verificar se todos os seus direitos foram respeitados.`,

  assedio: `O assédio moral e sexual no trabalho são situações graves que violam seus direitos. Você pode ter direito a:

• Indenização por danos morais
• Indenização por danos materiais
• Rescisão indireta (se o assédio partir do empregador)
• Estabilidade provisória (em caso de gravidez)
• Ação trabalhista para reparação de danos

É importante documentar todas as situações e buscar ajuda jurídica imediatamente.`,

  "horas-extras": `Sobre horas extras, você tem direito a:

• Adicional de 50% sobre a hora normal (ou mais, conforme acordo)
• Compensação em banco de horas (se houver acordo)
• Pagamento de horas extras não pagas (com correção monetária)
• Indenização por danos morais (se houver descumprimento sistemático)

É importante ter comprovantes do trabalho realizado além da jornada normal.`,

  "acidente-trabalho": `Em caso de acidente de trabalho, você tem direito a:

• Estabilidade de 12 meses após o retorno (se afastado por mais de 15 dias)
• Auxílio-doença acidentário (sem carência)
• Aposentadoria por invalidez (se houver incapacidade permanente)
• Indenização por danos morais e materiais
• Reabilitação profissional

É fundamental comunicar o acidente imediatamente e buscar atendimento médico.`,

  // Outros casos trabalhistas
  trabalho: `Em questões trabalhistas, você pode ter direito a:

• Verbas rescisórias
• Horas extras não pagas
• Adicionais (noturno, insalubridade, periculosidade)
• Férias e 13º proporcionais
• FGTS e multa de 40%
• Indenizações por danos morais e materiais

Cada caso é único e requer análise detalhada dos documentos e da situação específica.`,

  // Direito de Família
  familia: `Em questões de Direito de Família, posso ajudar com:

• Divórcio consensual ou litigioso
• Guarda de filhos e regulamentação de visitas
• Pensão alimentícia
• Partilha de bens
• Reconhecimento de paternidade
• Adoção

Cada situação familiar é única e requer uma abordagem sensível e personalizada.`,

  // Direito Criminal/Penal
  criminal: `Em questões criminais, você tem direito a:

• Defesa em todas as fases do processo
• Habeas corpus (quando houver ilegalidade)
• Medidas protetivas (em casos de violência)
• Revisão de processos
• Execução penal adequada

É fundamental ter uma defesa técnica desde o início do processo.`,

  penal: `Em questões penais, você tem direito a:

• Defesa em todas as fases do processo
• Habeas corpus (quando houver ilegalidade)
• Medidas protetivas (em casos de violência)
• Revisão de processos
• Execução penal adequada

É fundamental ter uma defesa técnica desde o início do processo.`,

  // Direito Previdenciário
  previdenciario: `Em questões previdenciárias, você pode ter direito a:

• Aposentadoria por idade ou tempo de contribuição
• Auxílio-doença
• Auxílio-acidente
• BPC/LOAS (Benefício de Prestação Continuada)
• Pensão por morte
• Revisão de benefícios negados

É importante verificar se você atende todos os requisitos e ter a documentação necessária.`,

  // Direito Civil
  civel: `Em questões cíveis, você pode ter direito a:

• Indenização por danos morais e materiais
• Cobrança de dívidas
• Revisão de contratos
• Negativação indevida
• Responsabilidade civil

Cada caso cível requer análise específica dos documentos e da situação.`,

  // Caso genérico
  outro: `Entendo que seu caso pode envolver questões jurídicas específicas.

Para uma análise mais precisa e orientação adequada, recomendo que você agende uma consulta com a Dra. Karine. Ela poderá avaliar seu caso em detalhes e indicar a melhor estratégia jurídica.

Posso ajudar você a agendar uma conversa?`,
};

/**
 * Mapeamento de áreas para sub-áreas específicas
 */
export const areaSubAreaMap: Record<string, string[]> = {
  trabalho: [
    "verbas-rescisorias",
    "demissao-injusta",
    "assedio",
    "horas-extras",
    "acidente-trabalho",
  ],
  familia: ["divorcio", "guarda", "pensao-alimenticia"],
  criminal: ["defesa-criminal", "habeas-corpus", "medidas-protetivas"],
  penal: ["defesa-criminal", "habeas-corpus", "medidas-protetivas"],
  previdenciario: ["aposentadoria", "auxilio-doenca", "bpc-loas"],
  civel: ["indenizacao", "cobranca", "negativacao-indevida"],
};

/**
 * Obter resposta automática baseada na sub-área ou área
 */
export function getDoubtResponse(area: string, subArea?: string): string {
  // Tentar primeiro pela sub-área específica
  if (subArea && doubtResponses[subArea]) {
    return doubtResponses[subArea];
  }

  // Tentar pela área geral
  if (doubtResponses[area]) {
    return doubtResponses[area];
  }

  // Fallback genérico
  return (
    doubtResponses["outro"] ||
    "Não foi possível encontrar uma resposta específica para seu caso. Recomendo agendar uma consulta para análise detalhada."
  );
}
