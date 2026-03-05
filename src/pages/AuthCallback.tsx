/**
 * AuthCallback - Página dedicada para processar o retorno do OAuth Microsoft (MSAL).
 * 
 * Esta página é carregada dentro do popup do MSAL após o login.
 * Ela processa o token e fecha o popup automaticamente.
 * NÃO deve carregar a plataforma inteira (MainLayout, Sidebar, etc).
 */

import { useEffect } from "react";
import { PublicClientApplication } from "@azure/msal-browser";
import { msalConfig } from "@/lib/msalConfig";
import { Loader2 } from "lucide-react";

export default function AuthCallback() {
  useEffect(() => {
    const processAuth = async () => {
      try {
        const msalInstance = new PublicClientApplication(msalConfig);
        await msalInstance.initialize();
        await msalInstance.handleRedirectPromise();
        // Fecha o popup após processar o token
        window.close();
      } catch (err) {
        console.error("[MSAL Callback] Error processing auth response:", err);
        // Tenta fechar mesmo em caso de erro
        window.close();
      }
    };

    processAuth();
  }, []);

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Processing authentication...</p>
      </div>
    </div>
  );
}
