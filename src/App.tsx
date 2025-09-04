import React from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import ProtectedRoute from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import NotFound from "./pages/NotFound";
import DashboardBackOffice from "./pages/DashboardBackOffice";
import Planning from "./pages/Planning";
import PlanningN8N from "./pages/PlanningN8N";
import MarketingDashboard from "./pages/MarketingDashboard";

import AdminRoute from "./components/AdminRoute";
import AdminUsers from "./pages/admin/Users";
import ProjectSetupStep1 from "./pages/projects/new/step-1/ProjectSetupStep1";
import ProjectSetupStep2 from "./pages/projects/new/step-2/ProjectSetupStep2";
import ProjectSetupStep3 from "./pages/projects/new/step-3/ProjectSetupStep3";
import ProjectSetupStep4 from "./pages/projects/new/step-4/ProjectSetupStep4";
import ProjectSetupStep5 from "./pages/projects/new/step-5/ProjectSetupStep5";
import ProjectSetupStep6 from "./pages/projects/new/step-6/ProjectSetupStep6";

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
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="/backoffice" element={<ProtectedRoute><DashboardBackOffice /></ProtectedRoute>} />
            <Route path="/marketing" element={<ProtectedRoute><MarketingDashboard /></ProtectedRoute>} />
            <Route path="/planning" element={<ProtectedRoute><Planning /></ProtectedRoute>} />
            <Route path="/planning-n8n" element={<ProtectedRoute><PlanningN8N /></ProtectedRoute>} />
            
            <Route path="/projects/new/step-1" element={<ProtectedRoute><ProjectSetupStep1 /></ProtectedRoute>} />
            <Route path="/projects/new/step-2" element={<ProtectedRoute><ProjectSetupStep2 /></ProtectedRoute>} />
            <Route path="/projects/new/step-3" element={<ProtectedRoute><ProjectSetupStep3 /></ProtectedRoute>} />
            <Route path="/projects/new/step-4" element={<ProtectedRoute><ProjectSetupStep4 /></ProtectedRoute>} />
            <Route path="/projects/new/step-5" element={<ProtectedRoute><ProjectSetupStep5 /></ProtectedRoute>} />
            <Route path="/projects/new/step-6" element={<ProtectedRoute><ProjectSetupStep6 /></ProtectedRoute>} />
            <Route path="/admin/users" element={<AdminRoute><AdminUsers /></AdminRoute>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
  );
};

export default App;
