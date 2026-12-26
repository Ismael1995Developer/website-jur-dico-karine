// Configurações centralizadas da Dra. Karine Paulino
// Página interna de agendamento (substitui o antigo link do Google Calendar,
// que foi desativado). Todos os botões "Agendar" apontam para cá.
export const APPOINTMENT_LINK = "/agendamento";

/** Login do escritório no LegisPro. Agendamento e contato continuam no site. */
export const LEGISPRO_LOGIN_URL =
  "https://legispro.leadforgedigital.com.br/painel/login";

export const LAWYER_CONFIG = {
  // Dados pessoais
  name: "Dra. Karine Paulino",
  fullName: "Karine Alves Paulino",
  oabNumber: "137.760",
  oabState: "RS",

  // Data de fundação do escritório (ajuste conforme necessário)
  foundingDate: "2022-01-01", // Formato YYYY-MM-DD

  // Contato
  phone: "(54) 99214-3922",
  whatsapp: "5554992143922",
  email: "advkarinecorreia@gmail.com",

  // Dados da empresa
  cnpj: "67.112.211/0001-97",

  // Endereço
  address:
    "Rua Marquês do Herval, 1439 - Sala 303 - Centro Caxias do Sul - RS 95020-261 Brasil",

  // Especializações
  specializations: [
    "Direito do Trabalho",
    "Direito de Família",
    "Direito Criminal",
  ],

  // Formação
  education:
    "Graduação em Direito pela Faculdade da Serra Gaúcha (FSG); pós-graduada em Direito e Processo do Trabalho e em Acidente do Trabalho e Doenças Ocupacionais",

  // Redes sociais
  socialMedia: {
    linkedin: "https://www.linkedin.com/in/karine-paulino",
    instagram: "https://www.instagram.com/karinepaulinoadv",
  },
};

// Função para calcular anos de experiência
export function getExperienceYears(): number {
  const founding = new Date(LAWYER_CONFIG.foundingDate);
  const now = new Date();

  let yearsDiff = now.getFullYear() - founding.getFullYear();
  const monthDiff = now.getMonth() - founding.getMonth();

  // Se ainda não chegou o mês de aniversário, subtrai 1 ano
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getDate() < founding.getDate())
  ) {
    yearsDiff--;
  }

  return Math.max(0, yearsDiff);
}

// Função para formatar experiência
export function getFormattedExperience(showPlus: boolean = true): string {
  const years = getExperienceYears();
  return `${years}${showPlus ? "+" : ""}`;
}
