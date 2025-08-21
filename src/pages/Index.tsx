import { Plus, BarChart3, Briefcase } from "lucide-react";
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import FeatureHighlights from "@/components/FeatureHighlights";
import ActionCard from "@/components/ActionCard";

const Index = () => {
  const handleCreateProject = () => {
    console.log("Criar novo projeto");
  };

  const handleAccessDashboard = () => {
    console.log("Acessar dashboard");
  };

  const handleAccessBackoffice = () => {
    console.log("Acessar backoffice");
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main>
        <HeroSection />
        <FeatureHighlights />
        
        {/* Action Cards Section */}
        <section className="py-16 px-6">
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <ActionCard
                icon={<Plus className="w-8 h-8" />}
                title="Criar Novo Projeto"
                description="Inicie um novo projeto de inovação com nossas ferramentas de IA especializadas"
                buttonText="Criar novo projeto"
                variant="primary"
                onClick={handleCreateProject}
              />
              
              <ActionCard
                icon={<BarChart3 className="w-8 h-8" />}
                title="Acessar Dashboard"
                description="Visualize métricas, relatórios e acompanhe o progresso de seus projetos"
                buttonText="Acessar Dashboard"
                onClick={handleAccessDashboard}
              />
              
              <ActionCard
                icon={<Briefcase className="w-8 h-8" />}
                title="Backoffice"
                description="Gerencie configurações, usuários e administre a plataforma"
                buttonText="Acessar Backoffice"
                onClick={handleAccessBackoffice}
              />
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Index;
