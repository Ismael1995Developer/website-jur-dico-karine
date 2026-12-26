/**
 * Subpáginas de serviço de cada área de atuação. Fonte dos links internos
 * das páginas de área (/servicos/<area>) para as próprias subpáginas.
 *
 * Ao criar ou remover uma página em src/app/servicos/<area>/<slug>, ajuste
 * esta lista (o teste servicos-por-area.test.ts confere os dois lados).
 */
export interface SubpaginaServico {
  href: string;
  titulo: string;
  resumo: string;
}

export type AreaComSubpaginas =
  | "trabalho"
  | "civel"
  | "familia"
  | "penal"
  | "previdenciario";

export const SERVICOS_POR_AREA: Record<AreaComSubpaginas, SubpaginaServico[]> =
  {
    trabalho: [
      {
        href: "/servicos/trabalho/verbas-rescisorias",
        titulo: "Verbas rescisórias",
        resumo:
          "Saldo de salário, férias, 13º, FGTS e aviso-prévio na demissão.",
      },
      {
        href: "/servicos/trabalho/acidente-trabalho",
        titulo: "Acidente de trabalho e doença ocupacional",
        resumo:
          "Direitos do trabalhador após acidente ou adoecimento ligado ao trabalho.",
      },
      {
        href: "/servicos/trabalho/assedio-moral-sexual",
        titulo: "Assédio moral e sexual",
        resumo:
          "Orientação sobre condutas abusivas no ambiente de trabalho e provas.",
      },
      {
        href: "/servicos/trabalho/elaboracao-rescisao-contratual",
        titulo: "Elaboração e rescisão contratual",
        resumo: "Contratos de trabalho, alterações e encerramento do vínculo.",
      },
      {
        href: "/servicos/trabalho/consultoria-empresas",
        titulo: "Consultoria trabalhista para empresas",
        resumo:
          "Orientação preventiva a empregadores sobre rotinas e obrigações.",
      },
    ],
    civel: [
      {
        href: "/servicos/civel/indenizacao-danos",
        titulo: "Indenização por danos morais e materiais",
        resumo: "Análise de situações que podem gerar reparação de danos.",
      },
      {
        href: "/servicos/civel/negativacao-indevida",
        titulo: "Negativação indevida (SPC/Serasa)",
        resumo: "Inclusão do nome em cadastros de inadimplentes sem motivo.",
      },
      {
        href: "/servicos/civel/cobranca-dividas",
        titulo: "Cobrança de dívidas",
        resumo: "Medidas judiciais e extrajudiciais para valores devidos.",
      },
    ],
    familia: [
      {
        href: "/servicos/familia/divorcio",
        titulo: "Divórcio consensual ou litigioso",
        resumo: "Separação, partilha de bens e acordos entre o casal.",
      },
      {
        href: "/servicos/familia/guarda-convivencia",
        titulo: "Guarda e convivência de filhos",
        resumo: "Guarda compartilhada ou unilateral e rotina de convivência.",
      },
      {
        href: "/servicos/familia/regulamentacao-visitas",
        titulo: "Regulamentação de visitas",
        resumo: "Definição de dias e horários de convivência com os filhos.",
      },
    ],
    penal: [
      {
        href: "/servicos/penal/defesa-criminal",
        titulo: "Defesa criminal",
        resumo: "Acompanhamento em inquérito policial e processo criminal.",
      },
      {
        href: "/servicos/penal/habeas-corpus",
        titulo: "Habeas corpus",
        resumo: "Pedido contra prisão ilegal ou ameaça à liberdade.",
      },
      {
        href: "/servicos/penal/medidas-protetivas",
        titulo: "Medidas protetivas",
        resumo: "Pedidos de proteção em situações de violência doméstica.",
      },
      {
        href: "/servicos/penal/execucao-penal",
        titulo: "Execução penal",
        resumo: "Acompanhamento do cumprimento da pena e dos seus direitos.",
      },
    ],
    previdenciario: [
      {
        href: "/servicos/previdenciario/aposentadorias",
        titulo: "Aposentadorias",
        resumo: "Tempo de contribuição, idade, especial e rural.",
      },
      {
        href: "/servicos/previdenciario/auxilio-doenca",
        titulo: "Auxílio por incapacidade temporária",
        resumo: "Benefício para quem está temporariamente sem poder trabalhar.",
      },
      {
        href: "/servicos/previdenciario/bpc-loas",
        titulo: "BPC/LOAS",
        resumo: "Benefício assistencial para idosos e pessoas com deficiência.",
      },
      {
        href: "/servicos/previdenciario/acao-contra-inss",
        titulo: "Ação judicial contra o INSS",
        resumo: "Revisão judicial de benefício negado, cessado ou calculado.",
      },
    ],
  };
