export interface BlogCategory {
  id: string;
  name: string;
  description: string;
  color: string;
  slug: string;
}

export const blogCategories: BlogCategory[] = [
  {
    id: "todos",
    name: "Todos",
    description: "Todos os artigos do blog",
    color: "bg-gray-800",
    slug: "todos",
  },
  {
    id: "atendimento-juridico",
    name: "Atendimento Jurídico E Consultas",
    description: "Artigos sobre consultas jurídicas e atendimento",
    color: "bg-gray-800",
    slug: "atendimento-juridico",
  },
  {
    id: "crimes-defesa",
    name: "Crimes E Defesa",
    description: "Artigos sobre direito penal e defesa criminal",
    color: "bg-gray-800",
    slug: "crimes-defesa",
  },
  {
    id: "direito-familia",
    name: "Direito de Família",
    description: "Artigos sobre divórcio, guarda, pensão e convivência",
    color: "bg-gray-800",
    slug: "direito-familia",
  },
  {
    id: "direitos-mulheres",
    name: "Direitos Das Mulheres",
    description: "Artigos sobre direitos específicos das mulheres",
    color: "bg-gray-800",
    slug: "direitos-mulheres",
  },
  {
    id: "direitos-cidadao",
    name: "Direitos Do Cidadão",
    description: "Artigos sobre direitos fundamentais do cidadão",
    color: "bg-gray-800",
    slug: "direitos-cidadao",
  },
  {
    id: "direitos-trabalhador",
    name: "Direitos Do Trabalhador",
    description: "Artigos sobre direitos trabalhistas",
    color: "bg-gray-800",
    slug: "direitos-trabalhador",
  },
];

/**
 * Id do filtro para a categoria gravada no post (texto livre do banco).
 * Compara pelo nome da categoria, sem diferença de maiúsculas/acentos, e
 * reconhece nomes antigos. Categoria desconhecida cai em "Atendimento".
 */
export function categoriaDoPost(categoria: string): string {
  const chave = normalizarCategoria(categoria);
  const exata = blogCategories.find(
    (c) => c.id !== "todos" && normalizarCategoria(c.name) === chave,
  );
  if (exata) return exata.id;
  const ALIASES: Record<string, string> = {
    "direito do trabalho": "direitos-trabalhador",
    "direito de familia": "direito-familia",
    "direito penal": "crimes-defesa",
    "direito criminal": "crimes-defesa",
  };
  return ALIASES[chave] ?? "atendimento-juridico";
}

function normalizarCategoria(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function getCategoryById(id: string): BlogCategory | undefined {
  return blogCategories.find((category) => category.id === id);
}

export function getCategoryBySlug(slug: string): BlogCategory | undefined {
  return blogCategories.find((category) => category.slug === slug);
}
