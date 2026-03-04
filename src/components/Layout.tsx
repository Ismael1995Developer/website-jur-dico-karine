import Header from "./Header";
import Footer from "./Footer";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  // #region agent log
  try {
    fetch('http://127.0.0.1:7242/ingest/fc9872cf-f5d8-422e-aef8-5b694b8abf44',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'Layout.tsx:9',message:'Layout render start',data:{hasChildren:!!children},timestamp:Date.now(),hypothesisId:'B1'})}).catch(()=>{});
  } catch(e) {}
  // #endregion
  return (
    <div className="flex flex-col">
      <Header />
      <main id="main-content" aria-label="Conteúdo principal do site">
        {children}
      </main>
      <Footer />
    </div>
  );
}
