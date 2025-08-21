import { Plus, BarChart3, Briefcase, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import FeatureHighlights from "@/components/FeatureHighlights";
import ActionCard from "@/components/ActionCard";

const Index = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  
  const handleCreateProject = () => {
    navigate("/projects/new/step-1");
  };

  const handleAccessDashboard = () => {
    console.log("Access dashboard");
  };

  const handleAccessBackoffice = () => {
    console.log("Access backoffice");
  };

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="flex justify-between items-center p-6 border-b">
        <Header />
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            Olá, {user?.user_metadata?.display_name || user?.email}
          </span>
          <Button 
            variant="outline" 
            size="sm" 
            onClick={handleSignOut}
            className="flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </Button>
        </div>
      </div>
      
      <main>
        <HeroSection />
        <FeatureHighlights />
        
        {/* Action Cards Section */}
        <section className="py-16 px-6">
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <ActionCard
                icon={<Plus className="w-8 h-8" />}
                title="Create New Project"
                description="Start a new innovation project with our specialized AI tools"
                buttonText="Create new project"
                variant="primary"
                onClick={handleCreateProject}
              />
              
              <ActionCard
                icon={<BarChart3 className="w-8 h-8" />}
                title="Access Dashboard"
                description="View metrics, reports and track the progress of your projects"
                buttonText="Access Dashboard"
                onClick={handleAccessDashboard}
              />
              
              <ActionCard
                icon={<Briefcase className="w-8 h-8" />}
                title="Backoffice"
                description="Manage settings, users and administer the platform"
                buttonText="Access Backoffice"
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
