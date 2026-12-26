import Image from "next/image";
import { CTASaibaMais } from "@/components/ui/buttons";

interface ServiceCardProps {
  title: string;
  description: string;
  href: string;
  icon: string;
  features: string[];
  isHighlighted?: boolean;
}

export default function ServiceCard({
  title,
  description,
  href,
  icon,
  features,
  isHighlighted = false,
}: ServiceCardProps) {
  return (
    <div
      data-track="service-card"
      className={`relative bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-3 h-full flex flex-col w-full max-w-sm mx-auto ${
        isHighlighted ? "ring-2 ring-primary scale-105" : ""
      }`}
    >
      {isHighlighted && (
        <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
          <span className="bg-primary text-white px-6 py-2 rounded-full text-sm font-bold shadow-lg">
            Área Principal
          </span>
        </div>
      )}

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col h-full">
        {/* Ícone */}
        <div className="mb-6">
          <Image
            src={icon}
            alt={`${title} - Ícone`}
            width={120}
            height={120}
            className="w-24 h-24 object-contain mx-auto"
          />
        </div>

        {/* Título e Descrição */}
        <h3 className="text-xl font-bold text-primary-dark mb-3 text-center">
          {title}
        </h3>
        <p className="text-gray-800 mb-4 leading-relaxed text-center flex-1 text-sm">
          {description}
        </p>

        {/* Features */}
        <ul className="space-y-2 mb-6">
          {features.map((feature, index) => (
            <li key={index} className="flex items-center text-sm text-gray-800">
              <svg
                className="w-4 h-4 text-secondary mr-2 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clipRule="evenodd"
                />
              </svg>
              {feature}
            </li>
          ))}
        </ul>

        {/* CTA */}
        <CTASaibaMais
          href={href}
          variant={isHighlighted ? "highlighted" : "default"}
          size="md"
        />
      </div>
    </div>
  );
}
