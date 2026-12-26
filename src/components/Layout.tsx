import Header from "./Header";
import Footer from "./Footer";
import WhatsAppFlutuante from "./WhatsAppFlutuante";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <div className="flex flex-col">
      <Header />
      <main id="main-content" aria-label="Conteúdo principal do site">
        {children}
      </main>
      <Footer />
      <WhatsAppFlutuante />
    </div>
  );
}
