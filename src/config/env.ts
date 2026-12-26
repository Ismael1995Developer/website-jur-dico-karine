export const env = {
  GA_ID: process.env.NEXT_PUBLIC_GA_ID || "G-G8VCYWRPMX",
  // Segunda propriedade GA4 — rastreada em paralelo à principal.
  GA_ID_2: process.env.NEXT_PUBLIC_GA_ID_2 || "G-9DRY88GZ8W",
  FB_PIXEL_ID: process.env.NEXT_PUBLIC_FB_PIXEL_ID || "1881276092449898",
  GA_ADS_ID: process.env.NEXT_PUBLIC_GA_ADS_ID || "",
  // Microsoft Clarity (mapa de calor e gravações). Vazio = não carrega.
  CLARITY_ID: process.env.NEXT_PUBLIC_CLARITY_ID || "",
  GOOGLE_MAPS_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  GOOGLE_BUSINESS_PROFILE_API_KEY:
    process.env.NEXT_PUBLIC_GOOGLE_BUSINESS_PROFILE_API_KEY ||
    "AIzaSyBL1l15m8EHPXFq_5_yw4n418Sxuub25tI",
  SITE_URL:
    process.env.NEXT_PUBLIC_SITE_URL || "https://karinepaulinoadvocacia.com.br",
  GOOGLE_SITE_VERIFICATION:
    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
    "D31w153DDeZzBE_zq7u0hg4OntqSeKUHUGeKAkC5NVg",
} as const;
