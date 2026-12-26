import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import path from "path";

const nextConfig: NextConfig = {
  // Configuração base
  reactStrictMode: true,

  // (gera .next/standalone)
  output: "standalone",
  // exceljs fica fora do bundle do webpack: o unzipper corrigido (>= 0.12.5,
  // forçado em `overrides`) tem um require opcional de @aws-sdk/client-s3
  // que só roda ao abrir zip direto do S3 — caminho que o sistema não usa.
  serverExternalPackages: ["exceljs"],

  // Evita o Next escolher o root errado quando há múltiplos lockfiles
  outputFileTracingRoot: path.join(__dirname),

  // Otimizações de performance
  compress: true,
  poweredByHeader: false,

  // Configurações de build
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Experimental (mantido)
  experimental: {
    optimizePackageImports: [
      "framer-motion",
      "lucide-react",
      "@radix-ui/react-icons",
      "@heroicons/react",
      "recharts",
    ],
    staleTimes: {
      dynamic: 0,
      static: 180,
    },
    // optimizeCss (critters) foi testado e descartado: no App Router o CSS
    // é gerenciado pelo React via data-precedence e o critters não o
    // intercepta nem no build nem em runtime — efeito zero. Não reativar.
  },

  // Otimizações de JS
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? {
            exclude: ["error", "warn"],
          }
        : false,
  },

  // Configurações de imagens
  images: {
    formats: ["image/webp", "image/avif"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 31536000,
    // SEC-01 (GHSA-2464-fhr4-w9xw): o otimizador não processa SVG nem busca
    // imagem de host remoto. Todas as imagens do site são arquivos locais
    // (/images, /uploads); SVG local usa `unoptimized` no próprio <Image>.
    dangerouslyAllowSVG: false,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },

  // Imagens enviadas pelo painel: o standalone só indexa `public/` no boot,
  // então /uploads é lido do disco pela rota. Em `beforeFiles` a rota atende
  // todos os uploads, inclusive os que já existiam na inicialização.
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/uploads/:filename",
          destination: "/api/uploads/:filename",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },

  // Redirects
  async redirects() {
    return [
      {
        source: "/blog/direitos-fundamentais-cidadao.html",
        destination: "/blog/direitos-fundamentais-cidadao",
        permanent: true,
      },
      {
        source: "/blog/defesa-criminal-processo.html",
        destination: "/blog/defesa-criminal-processo",
        permanent: true,
      },
      {
        source: "/blog/:slug*.html",
        destination: "/blog/:slug*",
        permanent: true,
      },
      {
        source: "/entenda-seus-direitos",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/servicosgeral/direito-civil",
        destination: "/servicos/civel",
        permanent: true,
      },
      {
        source: "/servicosgeral/:path*",
        destination: "/servicos",
        permanent: true,
      },
      {
        source: "/advogado-familiarista-caxias-do-sul",
        destination: "/servicos/familia",
        permanent: true,
      },
      {
        source: "/como-surgiu-a-lei-maria-da-penha",
        destination: "/blog/lei-maria-da-penha",
        permanent: true,
      },
      {
        source: "/adultizacao-digital",
        destination: "/blog",
        permanent: true,
      },
      {
        source: "/acordos-extrajudiciais",
        destination: "/servicos",
        permanent: true,
      },
      {
        source: "/ganhar-dinheiro-com-blog-juridico",
        destination: "/blog",
        permanent: true,
      },
      // Páginas duplicadas: uma URL principal por serviço (308 permanente).
      {
        source: "/servicos/criminal",
        destination: "/servicos/penal",
        permanent: true,
      },
      {
        source: "/servicos/trabalho/contratos",
        destination: "/servicos/trabalho/elaboracao-rescisao-contratual",
        permanent: true,
      },
      {
        source: "/servicos/trabalho/assedio",
        destination: "/servicos/trabalho/assedio-moral-sexual",
        permanent: true,
      },
      {
        source: "/direito-trabalhista",
        destination: "/servicos/trabalho",
        permanent: true,
      },
    ];
  },

  // Headers
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    const staticAssetCacheControl = isDev
      ? "no-store, no-cache, must-revalidate, max-age=0"
      : "public, max-age=31536000, immutable";

    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          {
            key: "Referrer-Policy",
            value: "origin-when-cross-origin",
          },
          // Cross-Origin-Opener-Policy: isola a janela de nível superior
          // (proteção contra ataques via window.opener / tabnabbing).
          // Usamos "same-origin-allow-popups" e NÃO "same-origin" porque o
          // agendamento abre o Google Calendar (calendar.app.google) em popup,
          // que precisa manter a referência à janela que o abriu.
          {
            key: "Cross-Origin-Opener-Policy",
            value: "same-origin-allow-popups",
          },
          // Content Security Policy
          // SEGURANÇA: Política restritiva em produção, mais permissiva apenas em desenvolvimento
          //
          // DESENVOLVIMENTO:
          // - 'unsafe-eval': Necessário para HMR (Hot Module Replacement) do Next.js
          // - 'unsafe-inline': Necessário para scripts inline do Next.js em dev
          //
          // Microsoft Clarity (www.clarity.ms, *.clarity.ms e c.bing.com) fica
          // liberado aqui, mas só carrega com NEXT_PUBLIC_CLARITY_ID e aceite
          // de cookies de analytics (src/components/MicrosoftClarity.tsx).
          // PRODUÇÃO:
          // - SEM 'unsafe-eval': Bloqueia eval(), new Function(), etc. (segurança máxima)
          // - 'unsafe-inline': Necessário apenas para dataLayer do Google Analytics
          //   (poderia ser substituído por nonce em futura otimização)
          {
            key: "Content-Security-Policy",
            value: isDev
              ? // DESENVOLVIMENTO: Permissivo para HMR do Next.js
                // 'unsafe-eval' é necessário apenas para Hot Module Replacement
                // http://127.0.0.1:7242 é necessário para debug logging em desenvolvimento
                "default-src 'self'; " +
                "script-src 'self' 'unsafe-eval' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://static.cloudflareinsights.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "style-src 'self' 'unsafe-inline'; " +
                "img-src 'self' data: https: https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "font-src 'self' data:; " +
                "connect-src 'self' http://127.0.0.1:7242 https://viacep.com.br https://www.google-analytics.com https://www.googletagmanager.com https://www.google.com https://www.facebook.com https://connect.facebook.net https://cloudflareinsights.com https://static.cloudflareinsights.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "frame-src 'self' https://www.googletagmanager.com https://calendar.app.google; " +
                "object-src 'none'; " +
                "base-uri 'self'; " +
                "form-action 'self' https://calendar.app.google;"
              : // PRODUÇÃO: Restritivo - SEM unsafe-eval para máxima segurança
                // Bloqueia eval(), new Function(), setTimeout(string), setInterval(string)
                // Protege contra XSS e injeção de código malicioso
                "default-src 'self'; " +
                "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://connect.facebook.net https://static.cloudflareinsights.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "style-src 'self' 'unsafe-inline'; " +
                "img-src 'self' data: https: https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "font-src 'self' data:; " +
                "connect-src 'self' https://viacep.com.br https://www.google-analytics.com https://www.googletagmanager.com https://www.google.com https://www.facebook.com https://connect.facebook.net https://cloudflareinsights.com https://static.cloudflareinsights.com https://www.clarity.ms https://*.clarity.ms https://c.bing.com; " +
                "frame-src 'self' https://www.googletagmanager.com https://calendar.app.google; " +
                "object-src 'none'; " +
                "base-uri 'self'; " +
                "form-action 'self' https://calendar.app.google;",
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      // Cache para recursos estáticos do Next.js (JS chunks, CSS)
      {
        source: "/_next/static/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      // Cache para imagens otimizadas do Next.js
      {
        source: "/_next/image/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      // Cache para vídeos
      {
        source: "/videos/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      // Cache para ícones
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
      // Cache para CSS estático (accessibility.css, etc.)
      {
        source: "/css/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: staticAssetCacheControl,
          },
        ],
      },
    ];
  },

  // Webpack
  webpack: (config, { isServer, dev }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };

      // Excluir polyfill requestidlecallback para evitar violações de setTimeout
      // O polyfill é carregado por dependências transitivas mas não é necessário
      config.resolve.alias = {
        ...config.resolve.alias,
        requestidlecallback: false,
        "request-idle-callback": false,
      };
    }

    if (dev) {
      config.watchOptions = {
        ...config.watchOptions,
        // Evita erros EINVAL no Windows ao escanear arquivos especiais do disco.
        ignored:
          /(^|[\\/])(DumpStack\.log\.tmp|hiberfil\.sys|pagefile\.sys|swapfile\.sys|System Volume Information)([\\/]|$)/,
      };
    }

    if (!dev) {
      config.optimization.usedExports = true;
      config.optimization.sideEffects = false;
    }

    return config;
  },

  // MDX
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
};

const withMDX = createMDX({
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
    providerImportSource: "@mdx-js/react",
  },
});

export default withMDX(nextConfig);
