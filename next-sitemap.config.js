/** @type {import('next-sitemap').IConfig} */
const fs = require("fs");
const path = require("path");

// Função para obter imagens de uma página
function getPageImages(pagePath) {
  const images = [];

  // Imagens padrão do site
  const defaultImages = [
    {
      loc: "https://karinepaulinoadvocacia.com.br/images/social-share-1200x630.webp",
      title: "Dra. Karine Paulino - Advogada",
      caption: "Dra. Karine Paulino - Advogada Caxias do Sul",
    },
  ];

  // Imagens específicas por tipo de página
  if (pagePath === "/") {
    images.push({
      loc: "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.jpeg",
      title: "Dra. Karine Paulino",
      caption: "Dra. Karine Paulino - Advogada",
    });
  } else if (pagePath.startsWith("/atuacao/")) {
    images.push(
      {
        loc: "https://karinepaulinoadvocacia.com.br/images/og-karine-trabalhista.jpg",
        title: "Dra. Karine Paulino - Advocacia Trabalhista",
        caption: "Dra. Karine Paulino, advogada trabalhista - OAB/RS 137.760",
      },
      {
        loc: "https://karinepaulinoadvocacia.com.br/images/foto-karine-home-page.jpeg",
        title: "Dra. Karine Paulino",
        caption: "Dra. Karine Paulino, advogada atuante em Direito do Trabalho",
      },
    );
  } else if (pagePath.startsWith("/servicos/trabalho")) {
    images.push({
      loc: "https://karinepaulinoadvocacia.com.br/images/social-trabalhista-1200x630.webp",
      title: "Direito do Trabalho",
      caption: "Direito do Trabalho - Dra. Karine Paulino",
    });
  } else if (pagePath.startsWith("/servicos/familia")) {
    images.push({
      loc: "https://karinepaulinoadvocacia.com.br/images/social-familia-1200x630.webp",
      title: "Direito de Família",
      caption: "Direito de Família - Dra. Karine Paulino",
    });
  } else if (pagePath.startsWith("/servicos/criminal")) {
    images.push({
      loc: "https://karinepaulinoadvocacia.com.br/images/social-criminal-1200x630.webp",
      title: "Direito Criminal",
      caption: "Direito Criminal - Dra. Karine Paulino",
    });
  }

  return images.length > 0 ? images : defaultImages;
}

// Função para obter lastmod dinâmico
function getLastMod(pagePath) {
  try {
    // Tentar obter data de modificação do arquivo
    const filePath = path.join(process.cwd(), "src/app", pagePath, "page.tsx");
    if (fs.existsSync(filePath)) {
      const stats = fs.statSync(filePath);
      return stats.mtime.toISOString();
    }
    // Tentar com page.tsx na raiz do path
    const altPath = path.join(process.cwd(), "src/app", `${pagePath}.tsx`);
    if (fs.existsSync(altPath)) {
      const stats = fs.statSync(altPath);
      return stats.mtime.toISOString();
    }
  } catch (error) {
    // Se não conseguir, usar data atual
  }
  return new Date().toISOString();
}

module.exports = {
  siteUrl: "https://karinepaulinoadvocacia.com.br",
  generateRobotsTxt: false, // Desabilitado para usar o arquivo manual (public/robots.txt)
  // O arquivo manual não contém diretivas inválidas como Content-Signal
  // sitemap.xml vira índice: páginas estáticas (sitemap-0.xml, gerado aqui)
  // + blog (sitemap-blog.xml, gerado na hora pelo app a partir do banco).
  generateIndexSitemap: true,
  exclude: [
    // Blog fica no sitemap dinâmico (src/app/sitemap-blog.xml/route.ts).
    "/blog",
    "/blog/*",
    "/sitemap-blog.xml",
    // BUG-025: prefixo real do painel administrativo (as entradas abaixo,
    // /dashboard, /login, /erp, são de uma estrutura de rotas anterior que
    // não existe mais — mantidas para não perder o registro histórico, mas
    // /painel/* é quem efetivamente precisa ficar de fora do sitemap hoje).
    "/painel",
    "/painel/*",
    "/acesso-site",
    "/dashboard/*",
    "/login",
    "/erp",
    "/_dashboard_temp/*",
    "/_login_temp/*",
    "/api/*",
    "/admin/*",
    // URLs antigas removidas (404) - não incluir no sitemap
    "/adultizacao-digital",
    "/acordos-extrajudiciais",
    "/entenda-seus-direitos",
    "/servicosgeral/*",
    "/ganhar-dinheiro-com-blog-juridico",
    "/advogado-familiarista-caxias-do-sul",
    "/como-surgiu-a-lei-maria-da-penha",
    "/blog/*.html",
  ],
  robotsTxtOptions: {
    policies: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/painel",
          "/acesso-site",
          "/dashboard/",
          "/login",
          "/erp",
          "/api/",
          "/admin/",
          "/_dashboard_temp/",
          "/_login_temp/",
          // URLs antigas removidas (404)
          "/adultizacao-digital",
          "/acordos-extrajudiciais",
          "/entenda-seus-direitos",
          "/servicosgeral/",
          "/ganhar-dinheiro-com-blog-juridico",
          "/advogado-familiarista-caxias-do-sul",
          "/como-surgiu-a-lei-maria-da-penha",
          "/blog/*.html",
        ],
      },
    ],
    additionalSitemaps: [
      "https://karinepaulinoadvocacia.com.br/sitemap-blog.xml",
    ],
    // Não adicionar diretivas customizadas que não são padrão robots.txt
    // A diretiva "Content-Signal" não é padrão e causa erro de validação
  },
  changefreq: "weekly",
  priority: 0.7,
  sitemapSize: 7000,
  transform: async (config, path) => {
    // Configurar prioridades específicas para diferentes tipos de páginas
    let priority = 0.7;
    let changefreq = "weekly";

    // Página inicial - máxima prioridade
    if (path === "/") {
      priority = 1.0;
      changefreq = "daily";
    }
    // Páginas de cidades - ALTA PRIORIDADE para SEO local
    else if (path.startsWith("/atuacao/")) {
      priority = 0.95; // Prioridade muito alta para SEO local
      changefreq = "weekly";
    }
    // Páginas de serviços - alta prioridade
    else if (path.startsWith("/servicos/")) {
      priority = 0.9;
      changefreq = "weekly";
    }
    // Blog - alta prioridade para SEO
    else if (path.startsWith("/blog/")) {
      priority = 0.8;
      changefreq = "weekly";
    }
    // Páginas principais
    else if (["/contato", "/quem-somos", "/agendamento"].includes(path)) {
      priority = 0.8;
      changefreq = "weekly";
    }
    // Políticas - menor prioridade
    else if (path.startsWith("/politicas/")) {
      priority = 0.4;
      changefreq = "monthly";
    }

    // Obter lastmod dinâmico
    const lastmod = getLastMod(path);

    // Remover imagens do sitemap para evitar problemas com undefined
    // As imagens já estão no OpenGraph e Schema.org, não precisam estar no sitemap
    return {
      loc: path,
      changefreq,
      priority,
      lastmod, // Lastmod dinâmico
      // Não incluir images no sitemap para evitar undefined
    };
  },
};
