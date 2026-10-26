import Image from "next/image";

export default function DeveloperBanner() {
  return (
    <div className="bg-gradient-to-r from-gray-800 to-gray-900 py-3">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex items-center justify-center gap-3">
          <Image
            src="/images/devisma.svg"
            alt="José Ismael - Desenvolvedor"
            width={32}
            height={32}
            unoptimized
            className="rounded-full object-cover"
          />
          <span className="text-white text-sm font-medium">
            Desenvolvido por{" "}
            <a
              href="https://www.leadforgedigital.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-400 hover:text-orange-300 transition-colors underline"
            >
              José Ismael Dev
            </a>
          </span>
        </div>
      </div>
    </div>
  );
}
