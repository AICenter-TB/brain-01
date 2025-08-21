import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import ProjectSetupStep1 from "./pages/projects/new/step-1/ProjectSetupStep1";
import ProjectSetupStep2 from "./pages/projects/new/step-2/ProjectSetupStep2";
import ProjectSetupStep3 from "./pages/projects/new/step-3/ProjectSetupStep3";
import ProjectSetupStep4 from "./pages/projects/new/step-4/ProjectSetupStep4";
import ProjectSetupStep5 from "./pages/projects/new/step-5/ProjectSetupStep5";
import ProjectSetupStep6 from "./pages/projects/new/step-6/ProjectSetupStep6";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/projects/new/step-1" element={<ProjectSetupStep1 />} />
          <Route path="/projects/new/step-2" element={<ProjectSetupStep2 />} />
          <Route path="/projects/new/step-3" element={<ProjectSetupStep3 />} />
          <Route path="/projects/new/step-4" element={<ProjectSetupStep4 />} />
          <Route path="/projects/new/step-5" element={<ProjectSetupStep5 />} />
          <Route path="/projects/new/step-6" element={<ProjectSetupStep6 />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
