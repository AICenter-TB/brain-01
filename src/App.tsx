import React from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider } from "next-themes";
import ProtectedRoute from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import DashboardBackOffice from "./pages/DashboardBackOffice";
import ProjectsDashboard from "./pages/ProjectsDashboard";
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
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="/backoffice" element={<ProtectedRoute><DashboardBackOffice /></ProtectedRoute>} />
            <Route path="/conhecimento" element={<ProtectedRoute><KnowledgeManagement /></ProtectedRoute>} />
            <Route path="/projects" element={<ProtectedRoute><ProjectsDashboard /></ProtectedRoute>} />
            <Route path="/projects/:id" element={<ProtectedRoute><ProjectDetails /></ProtectedRoute>} />
            <Route path="/projects/:id/mindmap" element={<ProtectedRoute><MindMap /></ProtectedRoute>} />
            <Route path="/projects/:id/kanban" element={<ProtectedRoute><Kanban /></ProtectedRoute>} />
            <Route path="/projects/:id/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/projects/:id/setup" element={<ProtectedRoute><ProjectSetup /></ProtectedRoute>} />
            <Route path="/projects/new" element={<ProtectedRoute><ProjectSetup /></ProtectedRoute>} />
            <Route path="/documents/:id" element={<ProtectedRoute><DocumentView /></ProtectedRoute>} />
            <Route path="/filling-guide" element={<ProtectedRoute><FillingGuide /></ProtectedRoute>} />
            <Route path="/pm-dashboard" element={<ProtectedRoute><PMDashboard /></ProtectedRoute>} />
            <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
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
