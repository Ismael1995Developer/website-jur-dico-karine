import type { PublicPost } from "@/lib/blog";
import {
  LOGO,
  ORGANIZATION_ID,
  PERSON_ID,
  SITE_URL,
  absoluteUrl,
} from "@/data/escritorio";

/** JSON-LD BlogPosting de um post (headline, datas, autora, editora, imagem). */
export default function BlogPostingSchema({ post }: { post: PublicPost }) {
  const url = `${SITE_URL}/blog/${post.slug}`;
  const imagem = post.image.startsWith("http")
    ? post.image
    : absoluteUrl(post.image);

  const data = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    headline: post.title.slice(0, 110),
    description: post.excerpt,
    image: [imagem],
    datePublished: post.date,
    dateModified: post.updatedAt,
    inLanguage: "pt-BR",
    articleSection: post.category,
    ...(post.tags.length > 0 && { keywords: post.tags.join(", ") }),
    author: {
      "@type": "Person",
      "@id": PERSON_ID,
      name: post.author,
      url: `${SITE_URL}/quem-somos`,
    },
    publisher: {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: "Dra. Karine Paulino - Advocacia",
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl(LOGO.path),
        width: LOGO.width,
        height: LOGO.height,
      },
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
