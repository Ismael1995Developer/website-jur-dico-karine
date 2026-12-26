/**
 * Depoimentos / avaliações REAIS de clientes.
 *
 * IMPORTANTE (política do Google de rich snippets de avaliação):
 *  - Use SOMENTE avaliações reais (ex.: copiadas do Google Business Profile).
 *  - O `aggregateRating` precisa refletir a nota e a contagem reais.
 *  - As avaliações precisam estar VISÍVEIS nesta página (a seção abaixo cuida disso).
 *  - NÃO invente nomes, notas ou textos — isso pode gerar ação manual do Google.
 *
 * Enquanto `depoimentos` estiver vazio, a seção não é renderizada.
 * Não há JSON-LD de avaliações: reviews do próprio negócio no próprio site não
 * são elegíveis a rich snippet (diretrizes do Google).
 */
export interface Depoimento {
  /** Nome do autor exatamente como aparece na avaliação pública */
  author: string;
  /** Nota de 1 a 5 */
  rating: number;
  /** Texto da avaliação */
  text: string;
  /** Data de publicação no formato AAAA-MM-DD */
  datePublished: string;
  /** Foto do autor (caminho relativo a /public) — opcional */
  photo?: string;
}

/**
 * Total agregado REAL do Google Business Profile.
 * Preencher com os números exatos exibidos no perfil do Google.
 * Deixe como `null` enquanto não tiver os dados confirmados.
 */
export const REVIEWS_AGGREGATE: {
  ratingValue: number;
  reviewCount: number;
} | null = { ratingValue: 5.0, reviewCount: 4 };
// Atualize `reviewCount`/`ratingValue` caso o total no Google mude e adicione
// as novas avaliações em `depoimentos` para manter o schema coerente com o visível.

/**
 * Avaliações reais publicadas no Google Business Profile.
 * Datas aproximadas ("10 meses atrás" em relação a jun/2026).
 */
export const depoimentos: Depoimento[] = [
  {
    author: "Daniel Maurillio",
    rating: 5,
    text: "A Dra. Karine me atendeu com muita atenção e profissionalismo. Resolveu meu caso de forma rápida e eficiente. Recomendo muito o trabalho dela!",
    datePublished: "2025-09-10",
    photo: "/images/depoimento/Foto Daniel Maurillio depoimento.webp",
  },
  {
    author: "Tauane dos Santos",
    rating: 5,
    text: "Excelente advogada! Me ajudou em um momento muito difícil e sempre esteve disponível para esclarecer minhas dúvidas. Profissional dedicada e competente.",
    datePublished: "2025-09-15",
    photo: "/images/depoimento/Foto Tauane dos Santos depoimento.webp",
  },
  {
    author: "José Ismael Correia",
    rating: 5,
    text: "A Dra. Karine é uma profissional incrível. Atendimento humanizado, explicou tudo com clareza e garantiu meus direitos. Com certeza a indicarei para amigos e familiares.",
    datePublished: "2025-10-01",
    photo: "/images/depoimento/foto José ismael correia Depoimento.webp",
  },
  {
    author: "Cristiano Silveira",
    rating: 5,
    text: "Sou dono de uma loja de celulares e sempre conto com a Dra. Karine para me ajudar a garantir que os direitos dos meus funcionários sejam respeitados. Ela orienta sobre contratos, obrigações trabalhistas e me ajuda a evitar problemas legais. Além disso, a Karine também me auxilia a proteger meus direitos como empresário, garantindo que minha empresa seja respeitada e que eu possa conduzir meu negócio com segurança e tranquilidade. O atendimento é sempre muito profissional e prático, o que me dá confiança para focar no crescimento da minha loja.",
    datePublished: "2025-08-15",
  },
  {
    author: "Jaqueline Paulino",
    rating: 5,
    text: "Como professora de uma escola estadual, sei que meus direitos nem sempre são respeitados ou claros. Por isso, sempre procuro a Dra. Karine quando preciso de orientação e apoio para garantir que tudo seja feito corretamente. Ela me ajuda a entender meus direitos, acompanha os processos e faz com que eu me sinta segura para receber o que realmente tenho direito. O atendimento dela é sempre muito cuidadoso, profissional e atencioso. Ter a Dra. Karine ao meu lado faz toda a diferença para que eu possa exercer minha profissão com tranquilidade e confiança.",
    datePublished: "2025-08-15",
  },
  {
    author: "Vagner Franceschini",
    rating: 5,
    text: "Eu sempre recorro à Dra. Karine quando tenho problemas com a casa que alugo. A imobiliária muitas vezes não resolve as coisas direito, se nega a prestar um bom serviço, e acaba complicando minha situação. Mas com a conversa e a ajuda da Karine, tudo se ajeita. Ela entende do assunto, sabe o que fazer e consegue alinhar os processos para que eu fique tranquilo. Sem ela, eu não saberia como resolver tanta burocracia. Confio muito no trabalho dela e recomendo para quem precisa de alguém competente e atenciosa.",
    datePublished: "2025-08-15",
  },
  {
    author: "Bianca Alves",
    rating: 5,
    text: "Precisei dos serviços da Karine, pois tinha um contrato de serviço de Internet, porém os serviços foram interrompidos e fiquei sem o serviço por umas 2 semanas e mesmo entrando em contato diversas vezes, o problema não era resolvido. Quando solicitei o cancelamento, quiseram me cobrar uma multa por cancelar o contrato antes do tempo, sendo que eles não estavam fornecendo os serviços adequados e nem deram suporte. Depois que ela entrou em contato, cancelei os serviços sem precisar pagar a multa. E também têm me auxiliado quanto aos meus direitos trabalhistas. É uma excelente profissional e muita dedicada. Recomendo seus serviços.",
    datePublished: "2025-08-15",
  },
];
