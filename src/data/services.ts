export interface Service {
  id: string;
  title: string;
  description: string;
  href: string;
  icon: string;
  features: string[];
  isHighlighted?: boolean;
  longDescription: string;
  keywords: string[];
}

export const services: Service[] = [
  {
    id: "empresarial",
    title: "DIREITO EMPRESARIAL",
    description:
      "Direito Empresarial é a área que protege a sociedade garantindo justiça e segurança. Conte com profissionais experientes para defender seus direitos com ética e responsabilidade.",
    href: "/servicos/empresarial",
    icon: "/icons/Direito-empresarial.webp",
    features: [
      "Contratos empresariais",
      "Sociedades e empresas",
      "Recuperação judicial",
      "Falência e concordata",
      "Propriedade intelectual",
      "Compliance empresarial",
    ],
    longDescription:
      "Atuante em Direito Empresarial oferecendo consultoria completa para empresas de todos os portes. Atuamos em questões societárias, contratos empresariais, recuperação judicial, propriedade intelectual e compliance, sempre buscando soluções eficazes para o crescimento e proteção do seu negócio.",
    keywords: [
      "direito empresarial",
      "contratos empresariais",
      "sociedades",
      "recuperação judicial",
      "propriedade intelectual",
      "compliance",
    ],
  },
  {
    id: "trabalho",
    title: "DIREITO TRABALHISTA",
    description:
      "Direito Trabalhista protege seus direitos no trabalho, garantindo justiça e segurança nas relações entre empregado e empregador. Conte com profissionais dedicados para defender seus interesses com ética e eficiência.",
    href: "/servicos/trabalho",
    icon: "/icons/Direito-trabalhista.webp",
    features: [
      "Rescisão sem justa causa",
      "Verbas rescisórias",
      "Acidentes de trabalho",
      "Assédio moral e sexual",
      "Horas extras e adicional noturno",
      "FGTS e 13º salário",
    ],
    isHighlighted: true,
    longDescription:
      "Atuante em Direito do Trabalho com mais de 3 anos de experiência, oferecendo consultoria completa para trabalhadores e empresas. Atuamos em casos de rescisão contratual, cálculo de verbas rescisórias, acidentes de trabalho, assédio moral e sexual, além de questões relacionadas ao FGTS, horas extras e direitos previdenciários.",
    keywords: [
      "direito trabalhista",
      "rescisão",
      "verbas rescisórias",
      "acidente trabalho",
      "assédio moral",
      "FGTS",
    ],
  },
  {
    id: "penal",
    title: "DIREITO PENAL",
    description:
      "Atuação em Direito Penal na defesa dos seus direitos, com ética e orientação clara em cada etapa do processo.",
    href: "/servicos/penal",
    icon: "/icons/Direito-Penal.webp",
    features: [
      "Defesa em inquéritos",
      "Habeas corpus",
      "Medidas protetivas",
      "Execução penal",
      "Pedido de liberdade",
      "Defesa em audiências",
    ],
    longDescription:
      "Defesa criminal em inquéritos policiais, processos criminais e execução penal. Atuamos em todas as fases do processo, desde a investigação até a execução da pena, sempre garantindo os direitos fundamentais do cliente.",
    keywords: [
      "defesa criminal",
      "habeas corpus",
      "inquérito policial",
      "medidas protetivas",
      "execução penal",
      "direito penal",
    ],
  },
  {
    id: "previdenciario",
    title: "DIREITO PREVIDENCIÁRIO",
    description:
      "Direito Previdenciário assegura seus benefícios sociais, como aposentadoria, auxílio-doença e pensão. Conte com advogados para garantir seus direitos com transparência, agilidade e confiança.",
    href: "/servicos/previdenciario",
    icon: "/icons/Direito-previdenciario.webp",
    features: [
      "Aposentadoria por idade e tempo",
      "Auxílio-doença",
      "BPC/LOAS",
      "Ação contra o INSS",
      "Revisão de benefícios",
      "Pensão por morte",
    ],
    longDescription:
      "Atuante em Direito Previdenciário com ampla experiência em ações contra o INSS. Atuamos em casos de aposentadoria, auxílios, benefícios assistenciais e revisões, sempre buscando garantir os direitos previdenciários dos nossos clientes.",
    keywords: [
      "aposentadoria",
      "INSS",
      "auxílio doença",
      "BPC LOAS",
      "direito previdenciário",
      "benefícios",
    ],
  },
  {
    id: "civel",
    title: "DIREITO CIVIL",
    description:
      "Direito Civil protege seus direitos em questões do dia a dia, como contratos, imóveis, família e obrigações. Conte com profissionais habilitados para garantir segurança, justiça e soluções eficazes para o seu caso.",
    href: "/servicos/civel",
    icon: "/icons/Direito-civil.webp",
    features: [
      "Contratos e obrigações",
      "Responsabilidade civil",
      "Direito do consumidor",
      "Danos morais e materiais",
      "Cobrança e dívidas",
      "Negativação indevida",
    ],
    longDescription:
      "Atuação em questões cíveis com foco em contratos, responsabilidade civil, direito do consumidor e questões patrimoniais. Oferecemos consultoria para empresas e pessoas físicas, sempre buscando a melhor solução para cada caso.",
    keywords: [
      "direito civil",
      "contratos",
      "responsabilidade civil",
      "consumidor",
      "danos morais",
      "cobrança",
    ],
  },
  {
    id: "familia",
    title: "DIREITO DE FAMÍLIA",
    description:
      "Direito de Família cuida das relações pessoais e familiares, como divórcio, guarda, pensão e adoção. Conte com um advogado familiar dedicado para proteger seus direitos com ética, respeito e apoio em momentos importantes da sua vida.",
    href: "/servicos/familia",
    icon: "/icons/Direito-familia.webp",
    features: [
      "Divórcio consensual e litigioso",
      "Pensão alimentícia",
      "Guarda compartilhada",
      "Regulamentação de visitas",
      "União estável",
      "Inventário e partilha",
    ],
    longDescription:
      "Atendimento em questões familiares com foco na resolução pacífica de conflitos. Oferecemos suporte completo em processos de divórcio, pensão alimentícia, guarda de filhos, regulamentação de visitas e questões patrimoniais, sempre priorizando o bem-estar da família.",
    keywords: [
      "divórcio",
      "pensão alimentícia",
      "guarda filhos",
      "direito família",
      "união estável",
      "inventário",
    ],
  },
];

export const getServiceById = (id: string): Service | undefined => {
  return services.find((service) => service.id === id);
};

export const getHighlightedServices = (): Service[] => {
  return services.filter((service) => service.isHighlighted);
};
