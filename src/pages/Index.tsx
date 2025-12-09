import { Plus, BarChart3, Briefcase, Moon, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from 'next-themes';
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import FeatureHighlights from "@/components/FeatureHighlights";
import ActionCard from "@/components/ActionCard";
import { useUserProfile } from "@/hooks/useUserProfile";
import brainLogo from "@/assets/brain-logo.png";

const Index = () => {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { canCreateProjects } = useUserProfile();
  
  const handleCreateProject = () => {
    navigate("/projects/new");
  };

  const handleAccessDashboard = () => {
    navigate("/projects");
  };

  const handleAccessBackoffice = () => {
    navigate("/backoffice");
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Theme Toggle for non-authenticated users */}
      <div className="absolute top-4 right-4 z-50">
        <Button 
          variant="ghost" 
          size="sm" 
          className="h-9 w-9"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
          <span className="sr-only">Alternar tema</span>
        </Button>
      </div>
      
      <Header />
      
      <main>
        <HeroSection />
        <FeatureHighlights />
        
        {/* Action Cards Section */}
        <section className="py-16 px-6">
          <div className="container mx-auto max-w-6xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {canCreateProjects && (
                <ActionCard
                  icon={<Plus className="w-8 h-8" />}
                  title="Create New Project"
                  description="Start a new innovation project with our specialized AI tools"
                  buttonText="Create new project"
                  variant="primary"
                  onClick={handleCreateProject}
                />
              )}
              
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
