import React, { Suspense, lazy } from 'react';
import { Toaster } from "@/components/ui/toaster";

import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { SecureAuthProvider } from "@/hooks/useSecureAuth";
import { ThemeProvider } from "next-themes";
import ProtectedRoute from "@/components/ProtectedRoute";
import { MainLayout } from "@/components/MainLayout";
import ScrollToTop from "./components/ScrollToTop";
import AdminRoute from "./components/AdminRoute";
import { Loader2 } from "lucide-react";

// Eagerly loaded (critical path)
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import Index from "./pages/Index";

// Retry wrapper for lazy imports — handles stale chunk errors after deploys
function lazyRetry(factory: () => Promise<{ default: React.ComponentType<any> }>) {
  return lazy(() =>
    factory().catch((err) => {
      // If chunk fails (stale deploy), reload once
      const key = 'lazy_retry_reload';
      const hasReloaded = sessionStorage.getItem(key);
      if (!hasReloaded) {
        sessionStorage.setItem(key, '1');
        window.location.reload();
        return new Promise(() => {}); // never resolves, page reloads
      }
      sessionStorage.removeItem(key);
      throw err;
    })
  );
}

// Deployment trigger comment - ensuring fresh build

// Lazy loaded (non-critical pages)
const DashboardBackOffice = lazyRetry(() => import("./pages/DashboardBackOffice"));
const ProjectsDashboard = lazyRetry(() => import("./pages/ProjectsDashboard"));
const MyProjects = lazyRetry(() => import("./pages/MyProjects"));
const KnowledgeManagement = lazyRetry(() => import("./pages/KnowledgeManagement"));
const ProjectDetails = lazyRetry(() => import("./pages/ProjectDetails"));
const ProjectPreviewClient = lazyRetry(() => import("./pages/ProjectPreviewClient"));
const DocumentView = lazyRetry(() => import("./pages/DocumentView"));
const Admin = lazyRetry(() => import("./pages/admin/Admin"));
const ProjectSetup = lazyRetry(() => import("./pages/projects/ProjectSetup"));
const Kanban = lazyRetry(() => import("@/pages/Kanban"));
const MindMap = lazyRetry(() => import("@/pages/MindMap"));
const Messages = lazyRetry(() => import("@/pages/Messages"));
const Slides = lazyRetry(() => import("@/pages/Slides"));
const SlidesStandalone = lazyRetry(() => import("@/pages/SlidesStandalone"));
const FillingGuide = lazyRetry(() => import("@/pages/FillingGuide"));
const Features = lazyRetry(() => import("@/pages/Features"));
const PMDashboard = lazyRetry(() => import("@/pages/PMDashboard"));
const MarketingDashboard = lazyRetry(() => import("@/pages/MarketingDashboard"));
const ChatBrain = lazyRetry(() => import("@/pages/ChatBrain"));
const BakeryTest = lazyRetry(() => import("@/pages/BakeryTest"));
const CopilotTest = lazyRetry(() => import("@/pages/CopilotTest"));
const AuthCallback = lazyRetry(() => import("@/pages/AuthCallback"));
const FAQ = lazyRetry(() => import("@/pages/FAQ"));
const Support = lazyRetry(() => import("@/pages/Support"));

const PageFallback = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <Loader2 className="h-8 w-8 animate-spin text-primary" />
  </div>
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 2 * 60 * 1000, // 2 min cache por padrão
      gcTime: 10 * 60 * 1000, // 10 min garbage collection
    }
  }
});

/**
 * App Principal - Usando SecureAuthProvider (Arquitetura Keyless)
 * 
 * O frontend NUNCA recebe JWTs ou chaves do Supabase.
 * Todas as operações passam por Edge Functions com tokens opacos.
 */
const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <SecureAuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <ScrollToTop />
              <Suspense fallback={<PageFallback />}>
                <Routes>
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/callback" element={<Suspense fallback={<PageFallback />}><AuthCallback /></Suspense>} />
                  <Route path="/" element={<ProtectedRoute><MainLayout><Index /></MainLayout></ProtectedRoute>} />
                  <Route path="/backoffice" element={<ProtectedRoute><MainLayout><DashboardBackOffice /></MainLayout></ProtectedRoute>} />
                  <Route path="/conhecimento" element={<ProtectedRoute><MainLayout><KnowledgeManagement /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects" element={<ProtectedRoute><MainLayout><ProjectsDashboard /></MainLayout></ProtectedRoute>} />
                  <Route path="/my-projects" element={<ProtectedRoute><MainLayout><MyProjects /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/new" element={<ProtectedRoute><MainLayout><ProjectSetup /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id" element={<ProtectedRoute><MainLayout><ProjectDetails /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id/preview" element={<ProjectPreviewClient />} />
                  <Route path="/projects/:id/mindmap" element={<ProtectedRoute><MainLayout><MindMap /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id/kanban" element={<ProtectedRoute><MainLayout><Kanban /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id/messages" element={<ProtectedRoute><MainLayout><Messages /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id/slides" element={<ProtectedRoute><MainLayout><Slides /></MainLayout></ProtectedRoute>} />
                  <Route path="/projects/:id/setup" element={<ProtectedRoute><MainLayout><ProjectSetup /></MainLayout></ProtectedRoute>} />
                  <Route path="/documents/:id" element={<ProtectedRoute><MainLayout><DocumentView /></MainLayout></ProtectedRoute>} />
                  <Route path="/filling-guide" element={<ProtectedRoute><MainLayout><FillingGuide /></MainLayout></ProtectedRoute>} />
                  <Route path="/features" element={<ProtectedRoute><MainLayout><Features /></MainLayout></ProtectedRoute>} />
                  <Route path="/pm-dashboard" element={<ProtectedRoute><MainLayout><PMDashboard /></MainLayout></ProtectedRoute>} />
                  <Route path="/marketing" element={<ProtectedRoute><MainLayout><MarketingDashboard /></MainLayout></ProtectedRoute>} />
                  <Route path="/bakery-test" element={<ProtectedRoute><MainLayout><BakeryTest /></MainLayout></ProtectedRoute>} />
                  <Route path="/copilot-test" element={<ProtectedRoute><MainLayout><CopilotTest /></MainLayout></ProtectedRoute>} />
                  <Route path="/chat-brain" element={<ProtectedRoute><MainLayout><ChatBrain /></MainLayout></ProtectedRoute>} />
                  <Route path="/slides" element={<ProtectedRoute><MainLayout><SlidesStandalone /></MainLayout></ProtectedRoute>} />
                  <Route path="/faq" element={<ProtectedRoute><MainLayout><FAQ /></MainLayout></ProtectedRoute>} />
                  <Route path="/support" element={<ProtectedRoute><MainLayout><Support /></MainLayout></ProtectedRoute>} />
                  <Route path="/admin" element={<AdminRoute><MainLayout><Admin /></MainLayout></AdminRoute>} />
                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </TooltipProvider>
        </SecureAuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
