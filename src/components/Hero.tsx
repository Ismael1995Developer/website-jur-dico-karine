import Image from "next/image";
import { Check, Star } from "lucide-react";
import { AVALIACOES_GOOGLE, formatarNota } from "@/data/avaliacoes-google";
import { FORMACAO, FOTO_KARINE, OAB } from "@/data/escritorio";
import { BotaoAgendar, BotaoWhatsApp } from "@/components/ui/BotoesContato";

/**
 * Primeira dobra da Home, pensada para o celular (80% das buscas):
 * quem é, o que faz, onde atende e os dois botões de contato antes da dobra.
 *
 * Componente de servidor e sem animação de entrada: o HTML já chega pronto
 * (sem conteúdo invisível até o JavaScript carregar) e o texto é o mesmo
 * para todos, o que mantém o LCP estável. Uma única foto com `priority`:
 * miniatura ao lado do nome no celular e retrato grande no desktop.
 *
 * Texto informativo, sem promessa de resultado (Provimento 205/2021).
 * Classes `text-neutral-white` em vez de `text-white`: o globals.css força
 * sombra preta em `.text-white`.
 */
export default function Hero() {
  const { nota, total, perfilUrl } = AVALIACOES_GOOGLE;

  return (
    <section
      aria-labelledby="hero-titulo"
      className="[&_p]:mb-0 bg-gradient-to-br from-primary via-primary to-primary-dark text-neutral-white"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-[88px_minmax(0,1fr)] items-center gap-x-4 gap-y-6 px-4 pb-10 pt-6 sm:grid-cols-[112px_minmax(0,1fr)] sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-16 lg:gap-y-6 lg:px-8 lg:py-20">
        {/* Foto: miniatura no celular, retrato no desktop */}
        <figure className="relative col-start-1 row-start-1 aspect-[4/5] w-full overflow-hidden rounded-xl ring-2 ring-neutral-white/30 lg:col-start-2 lg:row-span-2 lg:rounded-2xl lg:shadow-2xl">
          <Image
            src={FOTO_KARINE.path}
            alt="Dra. Karine Paulino, advogada em Caxias do Sul/RS"
            fill
            priority
            fetchPriority="high"
            sizes="(min-width: 1024px) 380px, (min-width: 640px) 112px, 88px"
            className="object-cover object-top"
          />
        </figure>

        {/* Identificação + nota no Google */}
        <div className="col-start-2 row-start-1 lg:col-start-1 lg:self-end">
          <p className="text-lg font-semibold sm:text-xl">
            Dra. Karine Paulino
          </p>
          <p className="mt-0.5 text-sm text-neutral-white/80 sm:text-base">
            Advogada · {OAB}
          </p>
          <a
            href={perfilUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-track-location="hero_google_rating"
            className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-sm text-neutral-white no-underline hover:bg-black/30"
          >
            <Star
              className="h-4 w-4 fill-secondary text-secondary"
              aria-hidden="true"
            />
            <span>
              <strong>{formatarNota(nota)}</strong> · {total} avaliações no
              Google
            </span>
            <span className="sr-only">(abre em nova aba)</span>
          </a>
        </div>

        {/* Mensagem principal, botões e credenciais */}
        <div className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-1 lg:self-start">
          <h1
            id="hero-titulo"
            className="text-[1.75rem] font-bold leading-tight sm:text-4xl lg:text-5xl"
          >
            Advocacia em Caxias do Sul, com atendimento em todo o Rio Grande do
            Sul
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-neutral-white/90 sm:text-lg">
            Direito do Trabalho, Família, Previdenciário, Cível e Penal.
            Atendimento presencial no escritório em Caxias do Sul e online para
            todo o RS.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <BotaoWhatsApp
              tom="sobre-escuro"
              peso="principal"
              location="hero"
            />
            <BotaoAgendar
              tom="sobre-escuro"
              peso="secundario"
              location="hero"
            />
          </div>

          <ul className="mt-7 space-y-2 text-sm text-neutral-white/90 sm:text-base">
            <li className="flex gap-2">
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-secondary sm:h-5 sm:w-5"
                aria-hidden="true"
              />
              Inscrita na {OAB}
            </li>
            <li className="flex gap-2">
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-secondary sm:h-5 sm:w-5"
                aria-hidden="true"
              />
              Graduada em {FORMACAO.graduacao} pela{" "}
              {FORMACAO.instituicaoGraduacao}
            </li>
            <li className="flex gap-2">
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-secondary sm:h-5 sm:w-5"
                aria-hidden="true"
              />
              <span>
                Pós-graduada em {FORMACAO.posGraduacoes.join(" e em ")}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
