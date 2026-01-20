/**
 * ProtectedRoute - Rota protegida com arquitetura Keyless
 * 
 * Usa useSecureAuth para verificar autenticação via tokens opacos.
 * Redireciona para /auth se não autenticado.
 */

import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, loading } = useSecureAuth();
  const navigate = useNavigate();
  const hasCheckedAuth = useRef(false);

  useEffect(() => {
    // Só redirecionar após o loading terminar e se não estiver autenticado
    if (!loading && !isAuthenticated && !hasCheckedAuth.current) {
      hasCheckedAuth.current = true;
      navigate('/auth', { replace: true });
    }
  }, [isAuthenticated, loading, navigate]);

  // Mostrar loading enquanto verifica sessão
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span className="text-muted-foreground">Verificando sessão...</span>
        </div>
      </div>
    );
  }

  // Não renderizar nada se não autenticado (redirecionamento em andamento)
  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}