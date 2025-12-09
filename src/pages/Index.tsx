import { useState, useEffect, useCallback } from "react";
import { Plus, BarChart3, Briefcase, Moon, Sun, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from 'next-themes';
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import FeatureHighlights from "@/components/FeatureHighlights";
import ActionCard from "@/components/ActionCard";
import { useUserProfile } from "@/hooks/useUserProfile";
import Scene3D from "@/components/3d/Scene3D";

const Index = () => {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { canCreateProjects } = useUserProfile();
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [scrollY, setScrollY] = useState(0);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    setMouse({
      x: e.clientX - window.innerWidth / 2,
      y: e.clientY - window.innerHeight / 2,
    });
  }, []);

  const handleScroll = useCallback(() => {
    setScrollY(window.scrollY);
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [handleMouseMove, handleScroll]);
  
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
    <div className="min-h-screen bg-background relative overflow-hidden">
      {/* Animated gradient background */}
      <div className="fixed inset-0 z-0">
        <div 
          className="absolute inset-0 bg-gradient-to-br from-background via-background to-primary/5"
          style={{
            transform: `translateY(${scrollY * 0.1}px)`,
          }}
        />
        <div 
          className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[150px] animate-pulse"
          style={{
            transform: `translate(${mouse.x * 0.02}px, ${mouse.y * 0.02}px)`,
            transition: 'transform 0.5s ease-out',
          }}
        />
        <div 
          className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-[120px] animate-pulse"
          style={{
            animationDelay: '1s',
            transform: `translate(${mouse.x * -0.015}px, ${mouse.y * -0.015}px)`,
            transition: 'transform 0.5s ease-out',
          }}
        />
        <div 
          className="absolute top-1/2 left-1/2 w-[400px] h-[400px] bg-purple-500/10 rounded-full blur-[100px] animate-pulse"
          style={{
            animationDelay: '2s',
            transform: `translate(${mouse.x * 0.01}px, ${mouse.y * 0.01}px)`,
            transition: 'transform 0.5s ease-out',
          }}
        />
      </div>

      {/* 3D Scene */}
      <div className="fixed inset-0 z-[1] pointer-events-none">
        <Scene3D mouse={mouse} />
      </div>

      {/* Grid pattern overlay */}
      <div 
        className="fixed inset-0 z-[2] pointer-events-none opacity-[0.015]"
        style={{
          backgroundImage: `linear-gradient(hsl(var(--foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--foreground)) 1px, transparent 1px)`,
          backgroundSize: '50px 50px',
        }}
      />

      {/* Theme Toggle */}
      <div className="fixed top-4 right-4 z-50">
        <Button 
          variant="ghost" 
          size="sm" 
          className="h-10 w-10 rounded-full bg-background/50 backdrop-blur-md border border-border/50 hover:bg-background/80 hover:scale-110 transition-all duration-300"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
          <span className="sr-only">Toggle theme</span>
        </Button>
      </div>
      
      {/* Content */}
      <div className="relative z-10">
        <Header />
        
        <main>
          <HeroSection mouse={mouse} />
          <FeatureHighlights />
          
          {/* Action Cards Section */}
          <section className="py-20 px-6 relative">
            {/* Section glow */}
            <div className="absolute inset-0 bg-gradient-to-b from-transparent via-primary/5 to-transparent pointer-events-none" />
            
            <div className="container mx-auto max-w-6xl relative">
              {/* Section header */}
              <div className="text-center mb-12">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium mb-4">
                  <Sparkles className="w-4 h-4" />
                  Get Started
                </div>
                <h2 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-foreground to-muted-foreground bg-clip-text text-transparent">
                  Choose Your Path
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {canCreateProjects && (
                  <div className="group">
                    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-transparent p-[1px] transition-all duration-500 hover:shadow-2xl hover:shadow-primary/20">
                      <ActionCard
                        icon={<Plus className="w-8 h-8" />}
                        title="Create New Project"
                        description="Start a new innovation project with our specialized AI tools"
                        buttonText="Create new project"
                        variant="primary"
                        onClick={handleCreateProject}
                      />
                    </div>
                  </div>
                )}
                
                <div className="group">
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-500/20 via-cyan-500/10 to-transparent p-[1px] transition-all duration-500 hover:shadow-2xl hover:shadow-cyan-500/20">
                    <ActionCard
                      icon={<BarChart3 className="w-8 h-8" />}
                      title="Access Dashboard"
                      description="View metrics, reports and track the progress of your projects"
                      buttonText="Access Dashboard"
                      onClick={handleAccessDashboard}
                    />
                  </div>
                </div>
                
                <div className="group">
                  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-purple-500/20 via-purple-500/10 to-transparent p-[1px] transition-all duration-500 hover:shadow-2xl hover:shadow-purple-500/20">
                    <ActionCard
                      icon={<Briefcase className="w-8 h-8" />}
                      title="Backoffice"
                      description="Manage settings, users and administer the platform"
                      buttonText="Access Backoffice"
                      onClick={handleAccessBackoffice}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Footer gradient */}
          <div className="h-32 bg-gradient-to-t from-background to-transparent" />
        </main>
      </div>
    </div>
  );
};

export default Index;
