import React from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "next-themes";
import ProtectedRoute from "@/components/ProtectedRoute";
import { MainLayout } from "@/components/MainLayout";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import DashboardBackOffice from "./pages/DashboardBackOffice";
import ProjectsDashboard from "./pages/ProjectsDashboard";
import MyProjects from "./pages/MyProjects";
import KnowledgeManagement from "./pages/KnowledgeManagement";
import ProjectDetails from "./pages/ProjectDetails";
import DocumentView from "./pages/DocumentView";

import AdminRoute from "./components/AdminRoute";
import Admin from "./pages/admin/Admin";
import ProjectSetup from "./pages/projects/ProjectSetup";
import ScrollToTop from "./components/ScrollToTop";
import Kanban from "@/pages/Kanban";
import MindMap from "@/pages/MindMap";
import Messages from "@/pages/Messages";
import FillingGuide from "@/pages/FillingGuide";
import PMDashboard from "@/pages/PMDashboard";
import MarketingDashboard from "@/pages/MarketingDashboard";
import DocumentCenter from "@/pages/DocumentCenter";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    }
  }
});

const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <ScrollToTop />
              <Routes>
                <Route path="/auth" element={<Auth />} />
                <Route path="/" element={<ProtectedRoute><MainLayout><Index /></MainLayout></ProtectedRoute>} />
                <Route path="/backoffice" element={<ProtectedRoute><MainLayout><DashboardBackOffice /></MainLayout></ProtectedRoute>} />
                <Route path="/conhecimento" element={<ProtectedRoute><MainLayout><KnowledgeManagement /></MainLayout></ProtectedRoute>} />
                <Route path="/projects" element={<ProtectedRoute><MainLayout><ProjectsDashboard /></MainLayout></ProtectedRoute>} />
                <Route path="/my-projects" element={<ProtectedRoute><MainLayout><MyProjects /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/:id" element={<ProtectedRoute><MainLayout><ProjectDetails /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/:id/mindmap" element={<ProtectedRoute><MainLayout><MindMap /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/:id/kanban" element={<ProtectedRoute><MainLayout><Kanban /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/:id/messages" element={<ProtectedRoute><MainLayout><Messages /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/:id/setup" element={<ProtectedRoute><MainLayout><ProjectSetup /></MainLayout></ProtectedRoute>} />
                <Route path="/projects/new" element={<ProtectedRoute><MainLayout><ProjectSetup /></MainLayout></ProtectedRoute>} />
                <Route path="/documents/:id" element={<ProtectedRoute><MainLayout><DocumentView /></MainLayout></ProtectedRoute>} />
                <Route path="/filling-guide" element={<ProtectedRoute><MainLayout><FillingGuide /></MainLayout></ProtectedRoute>} />
                <Route path="/pm-dashboard" element={<ProtectedRoute><MainLayout><PMDashboard /></MainLayout></ProtectedRoute>} />
                <Route path="/marketing" element={<ProtectedRoute><MainLayout><MarketingDashboard /></MainLayout></ProtectedRoute>} />
                <Route path="/document-center" element={<ProtectedRoute><MainLayout><DocumentCenter /></MainLayout></ProtectedRoute>} />
                <Route path="/admin" element={<AdminRoute><MainLayout><Admin /></MainLayout></AdminRoute>} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;