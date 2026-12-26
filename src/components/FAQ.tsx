import { ChevronDown } from "lucide-react";

interface FAQItem {
  question: string;
  answer: string;
  category?: string;
}

interface FAQProps {
  faqs: FAQItem[];
  title?: string;
  description?: string;
  fundo?: "creme" | "branco";
}

/**
 * Perguntas frequentes em acordeão enxuto (uma coluna, `<details>` nativo).
 * Componente de servidor: as respostas já vêm no HTML (bom para leitura,
 * SEO e para o FAQPage do JSON-LD), abrem sem JavaScript e funcionam com
 * teclado e leitor de tela.
 */
export default function FAQ({
  faqs,
  title = "Perguntas frequentes",
  description = "Respostas curtas para as dúvidas mais comuns.",
  fundo = "creme",
}: FAQProps) {
  return (
    <section
      aria-labelledby="faq-titulo"
      className={`[&_p]:mb-0 py-14 sm:py-20 ${fundo === "creme" ? "bg-neutral-cream" : "bg-white"}`}
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <h2
          id="faq-titulo"
          className="text-2xl font-bold text-gray-900 sm:text-3xl"
        >
          {title}
        </h2>
        {description && <p className="mt-2 text-gray-700">{description}</p>}

        <div className="mt-8 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {faqs.map((faq) => (
            <details key={faq.question} className="group">
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-gray-900 hover:bg-gray-50 focus:outline-none focus-visible:bg-gray-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
                <span>{faq.question}</span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-primary transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="px-5 pb-5 leading-relaxed text-gray-700">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
