import Link from "next/link";
import { Building2, MapPin, Video } from "lucide-react";
import { cidadesData } from "@/data/cidades";
import { OFFICE_ADDRESS_TEXT } from "@/data/escritorio";

export const ETAPAS_ATENDIMENTO = [
  {
    titulo: "Contato inicial",
    texto:
      "Você fala com o escritório pelo WhatsApp, por telefone ou pelo formulário e conta brevemente a sua situação.",
  },
  {
    titulo: "Análise da documentação",
    texto:
      "Com os documentos em mãos (contrato, contracheques, laudos, mensagens), a situação é analisada com cuidado.",
  },
  {
    titulo: "Orientação jurídica",
    texto:
      "Você recebe uma explicação clara sobre seus direitos, os caminhos possíveis e os próximos passos.",
  },
] as const;

/** Cidades com página própria (/atuacao/*), Caxias do Sul primeiro. */
const CIDADES = [
  { slug: "caxias-do-sul", nome: "Caxias do Sul" },
  ...Object.entries(cidadesData)
    .map(([slug, c]) => ({ slug, nome: c.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
];

interface ComoFuncionaProps {
  /** Quando informado, o texto do atendimento online cita a cidade. */
  cidade?: string;
  /** Título próprio (ex.: Caxias do Sul, onde também há atendimento presencial). */
  titulo?: string;
  /** Mostra a lista de cidades atendidas (Home). */
  mostrarCidades?: boolean;
  fundo?: "branco" | "creme";
}

/**
 * "Como funciona o atendimento" em 3 passos + modalidades (presencial em
 * Caxias do Sul, online para as demais cidades). Usado na Home e nas
 * páginas de cidade. Componente de servidor.
 */
export default function ComoFunciona({
  cidade,
  titulo: tituloProprio,
  mostrarCidades = false,
  fundo = "creme",
}: ComoFuncionaProps) {
  const titulo =
    tituloProprio ??
    (cidade
      ? `Como funciona o atendimento online para ${cidade}`
      : "Como funciona o atendimento");

  return (
    <section
      id="como-funciona"
      aria-labelledby="como-funciona-titulo"
      className={`[&_p]:mb-0 py-14 sm:py-20 ${fundo === "creme" ? "bg-neutral-cream" : "bg-white"}`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <h2
          id="como-funciona-titulo"
          className="text-2xl font-bold text-gray-900 sm:text-3xl"
        >
          {titulo}
        </h2>
        <p className="mt-2 max-w-2xl text-gray-700">
          Três etapas simples, com linguagem clara do início ao fim.
        </p>

        <ol className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
          {ETAPAS_ATENDIMENTO.map((etapa, i) => (
            <li
              key={etapa.titulo}
              className="flex gap-4 rounded-xl border border-gray-200 bg-white p-5 md:flex-col md:gap-3 md:p-6"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-base font-bold text-neutral-white"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {etapa.titulo}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-gray-700 sm:text-base">
                  {etapa.texto}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex gap-3 rounded-xl border border-gray-200 bg-white p-5">
            <Building2
              className="mt-0.5 h-6 w-6 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-gray-900">
                Presencial em Caxias do Sul
              </p>
              <p className="mt-1 text-sm text-gray-700">
                No escritório: {OFFICE_ADDRESS_TEXT}.
              </p>
            </div>
          </div>
          <div className="flex gap-3 rounded-xl border border-gray-200 bg-white p-5">
            <Video
              className="mt-0.5 h-6 w-6 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-gray-900">
                Online {cidade ? `para ${cidade}` : "para todo o RS"}
              </p>
              <p className="mt-1 text-sm text-gray-700">
                Por videoconferência e WhatsApp, com o envio de documentos pelo
                celular, sem precisar se deslocar.
              </p>
            </div>
          </div>
        </div>

        {mostrarCidades && (
          <div id="cidades-atuacao" className="mt-8 scroll-mt-24">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
              Cidades com página de atendimento
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {CIDADES.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/atuacao/${c.slug}`}
                    className="inline-flex min-h-[40px] items-center rounded-full border border-gray-300 bg-white px-4 text-sm text-gray-800 hover:border-primary hover:text-primary"
                  >
                    {c.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
