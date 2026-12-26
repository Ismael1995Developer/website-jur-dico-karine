import { organizationData } from "@/lib/structured-data";

/**
 * Entidade única do escritório (LegalService #organization), renderizada em
 * todas as páginas pelo layout. Páginas específicas não devem repeti-la.
 */
export default function OrganizationSchema() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationData) }}
    />
  );
}
