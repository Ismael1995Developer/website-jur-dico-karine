/**
 * Modalidades sugeridas para o campo "Tipo da ação". O banco guarda texto
 * livre (até 80 caracteres) — a lista só padroniza a escrita; "Outro tipo"
 * continua aceitando qualquer valor, e ações antigas com tipo fora da lista
 * abrem nesse modo sem perder o que estava salvo.
 */

export interface ActionTypeGroup {
  area: string;
  types: readonly string[];
}

export const ACTION_TYPE_GROUPS: readonly ActionTypeGroup[] = [
  {
    area: "Trabalhista",
    types: [
      "Reclamatória trabalhista",
      "Rescisão indireta",
      "Reconhecimento de vínculo empregatício",
      "Horas extras",
      "Adicional de insalubridade / periculosidade",
      "Acidente de trabalho / doença ocupacional",
      "Assédio moral / sexual no trabalho",
      "Verbas rescisórias",
      "Acordo extrajudicial trabalhista",
      "Defesa trabalhista (reclamada)",
      "Execução trabalhista",
    ],
  },
  {
    area: "Previdenciário",
    types: [
      "Aposentadoria por idade",
      "Aposentadoria por tempo de contribuição",
      "Aposentadoria especial",
      "Aposentadoria por invalidez",
      "Auxílio-doença / incapacidade temporária",
      "Auxílio-acidente",
      "Pensão por morte",
      "BPC / LOAS",
      "Salário-maternidade",
      "Revisão de benefício",
      "Planejamento previdenciário",
    ],
  },
  {
    area: "Família e Sucessões",
    types: [
      "Divórcio consensual",
      "Divórcio litigioso",
      "Dissolução de união estável",
      "Reconhecimento de união estável",
      "Pensão alimentícia",
      "Revisão / exoneração de alimentos",
      "Execução de alimentos",
      "Guarda",
      "Regulamentação de visitas",
      "Investigação de paternidade",
      "Inventário judicial",
      "Inventário extrajudicial",
      "Testamento",
      "Medida protetiva (Lei Maria da Penha)",
    ],
  },
  {
    area: "Cível",
    types: [
      "Indenização por danos morais",
      "Indenização por danos materiais",
      "Cobrança",
      "Execução de título extrajudicial",
      "Ação monitória",
      "Revisão contratual",
      "Rescisão contratual",
      "Obrigação de fazer",
      "Usucapião",
      "Despejo",
      "Reintegração de posse",
      "Consignação em pagamento",
    ],
  },
  {
    area: "Consumidor",
    types: [
      "Negativação indevida",
      "Cobrança indevida / repetição de indébito",
      "Vício ou defeito de produto/serviço",
      "Plano de saúde",
      "Problemas com companhia aérea",
      "Revisão de empréstimo / juros abusivos",
    ],
  },
  {
    area: "Criminal",
    types: [
      "Defesa criminal",
      "Habeas corpus",
      "Pedido de liberdade provisória",
      "Queixa-crime",
      "Assistência de acusação",
      "Execução penal",
    ],
  },
  {
    area: "Outros",
    types: [
      "Mandado de segurança",
      "Ação contra o poder público",
      "Juizado Especial Cível",
      "Consultoria / parecer",
      "Elaboração de contrato",
      "Notificação extrajudicial",
      "Mediação / conciliação",
    ],
  },
];

export const ACTION_TYPES: readonly string[] = ACTION_TYPE_GROUPS.flatMap(
  (group) => group.types,
);

/** O tipo salvo é uma das modalidades da lista? (comparação sem espaços extras) */
export function isListedActionType(value: string): boolean {
  const trimmed = value.trim();
  return ACTION_TYPES.includes(trimmed);
}
