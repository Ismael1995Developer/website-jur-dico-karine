import {
  organizationData,
  personData,
  generateFAQData,
  generateBreadcrumbData,
  generateArticleData,
  generateServiceData,
  localBusinessData,
  websiteData,
  generateWebPageData,
} from "@/lib/structured-data";

interface ArticleData {
  title: string;
  excerpt: string;
  image: string;
  date: string;
  category: string;
  tags?: string[];
  wordCount?: number;
  readTime: string;
  slug: string;
}

interface FAQData {
  question: string;
  answer: string;
}

interface BreadcrumbItem {
  name: string;
  url: string;
}

interface ExtendedStructuredDataProps {
  type:
    | "organization"
    | "person"
    | "article"
    | "faq"
    | "breadcrumb"
    | "service"
    | "localBusiness"
    | "website"
    | "webPage";
  data:
    | ArticleData
    | { faqs: FAQData[] }
    | { items: BreadcrumbItem[] }
    | Record<string, unknown>;
}

export default function StructuredData({
  type,
  data,
}: ExtendedStructuredDataProps) {
  const getStructuredData = () => {
    switch (type) {
      case "organization":
        return organizationData;

      case "person":
        return personData;

      case "article":
        const articleData = data as ArticleData;
        return generateArticleData({
          headline: articleData.title,
          description: articleData.excerpt,
          author: "Dra. Karine Paulino",
          datePublished: articleData.date,
          dateModified: articleData.date,
          image: articleData.image,
          url: `https://karinepaulinoadvocacia.com.br/blog/${articleData.slug}`,
        });

      case "faq":
        const faqData = data as { faqs: FAQData[] };
        return generateFAQData(faqData.faqs);

      case "breadcrumb":
        const breadcrumbData = data as { items: BreadcrumbItem[] };
        return generateBreadcrumbData(breadcrumbData.items);

      case "service":
        const serviceData = data as Record<string, unknown>;
        return generateServiceData({
          name: (serviceData.name as string) || "Serviços Jurídicos",
          description: (serviceData.description as string) || "Advocacia",
          provider: "Dra. Karine Paulino - Advogada",
          areaServed: (serviceData.areaServed as string[]) || [
            "Caxias do Sul",
            "Porto Alegre",
            "Rio Grande do Sul",
          ],
          serviceType: (serviceData.serviceType as string) || "Advocacia",
          offers: serviceData.offers as Record<string, unknown> | undefined,
        });

      case "localBusiness":
        return localBusinessData;

      case "website":
        return websiteData;

      case "webPage":
        const webPageData = data as Record<string, unknown>;
        return generateWebPageData({
          name:
            (webPageData.name as string) || "Dra. Karine Paulino - Advogada",
          description: (webPageData.description as string) || "Advocacia",
          url:
            (webPageData.url as string) ||
            "https://karinepaulinoadvocacia.com.br",
          isPartOf: "https://karinepaulinoadvocacia.com.br/#website",
          about: webPageData.about as Record<string, unknown> | undefined,
          mainEntity: webPageData.mainEntity as
            | Record<string, unknown>
            | undefined,
        });

      default:
        return {};
    }
  };

  const structuredData = getStructuredData();

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(structuredData),
      }}
    />
  );
}
