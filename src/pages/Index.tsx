import { Plus, BarChart3, Briefcase } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import FeatureHighlights from "@/components/FeatureHighlights";
import ActionCard from "@/components/ActionCard";

const Index = () => {
  const navigate = useNavigate();
  
  const handleCreateProject = () => {
    navigate("/projects/new/step-1");
  };

  const handleAccessDashboard = () => {
    console.log("Access dashboard");
  };

  const handleAccessBackoffice = () => {
    console.log("Access backoffice");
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
