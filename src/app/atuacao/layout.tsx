// As páginas deste segmento mostram "Artigos sobre..." (posts do banco):
// regeneradas a cada hora (ISR) para refletir posts novos sem novo deploy.
export const revalidate = 3600;

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
