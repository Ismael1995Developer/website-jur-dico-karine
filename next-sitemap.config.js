/** @type {import('next-sitemap').IConfig} */
module.exports = {
  siteUrl: "https://karinepaulinoadvocacia.com.br",
  generateRobotsTxt: true,
  generateIndexSitemap: false,
  exclude: [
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
    additionalSitemaps: ["https://karinepaulinoadvocacia.com.br/sitemap.xml"],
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
      changefreq: "monthly";
    }

    return {
      loc: path,
      changefreq,
      priority,
      lastmod: new Date().toISOString(),
    };
  },
};
