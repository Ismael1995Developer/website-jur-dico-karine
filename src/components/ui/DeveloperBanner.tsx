import Image from "next/image";

export default function DeveloperBanner() {
  // #region agent log
  try {
    fetch("http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: "DeveloperBanner.tsx:3",
        message: "DeveloperBanner render start",
        data: {},
        timestamp: Date.now(),
        hypothesisId: "B7",
      }),
    }).catch(() => {});
  } catch {}
  // #endregion
  return (
    <div className="bg-gradient-to-r from-gray-800 to-gray-900 py-3">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex items-center justify-center gap-3">
          <Image
            src="/images/devisma.svg"
            alt="José Ismael - Desenvolvedor"
            width={32}
            height={32}
            className="rounded-full object-cover"
          />
          <span className="text-white text-sm font-medium">
            Desenvolvido por{" "}
            <a
              href="https://personal-portfolio-topaz-eight.vercel.app/"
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
