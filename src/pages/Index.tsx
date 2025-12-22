import { useState, useEffect } from "react";
import { Plus, BarChart3, Briefcase, ArrowRight, Zap, Shield, Network, TrendingUp, Search, Bot } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useUserProfile } from "@/hooks/useUserProfile";

const Index = () => {
  const navigate = useNavigate();
  const { canCreateProjects } = useUserProfile();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);
  
  const handleCreateProject = () => navigate("/projects/new");
  const handleAccessDashboard = () => navigate("/projects");
  const handleAccessBackoffice = () => navigate("/backoffice");
  const handleAccessMarketing = () => navigate("/marketing");
  const handleAccessDocumentCenter = () => navigate("/document-center");
  const handleAccessAgentsBrain = () => navigate("/conhecimento");

  return (
    <div className="min-h-screen relative overflow-hidden bg-background">
      {/* Animated background grid - same as Auth */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--border)/0.3)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.3)_1px,transparent_1px)] bg-[size:60px_60px]" />
      
      {/* Gradient orbs - same as Auth */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse" />
      <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-primary/15 rounded-full blur-3xl animate-pulse delay-700" />
      <div className="absolute top-1/2 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl animate-pulse delay-1000" />
      
      {/* Circuit lines decoration - same as Auth */}
      <svg className="absolute inset-0 w-full h-full opacity-5" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="circuit" x="0" y="0" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M10 10 L50 10 L50 50 L90 50" fill="none" stroke="currentColor" strokeWidth="0.5"/>
            <circle cx="10" cy="10" r="2" fill="currentColor"/>
            <circle cx="50" cy="50" r="2" fill="currentColor"/>
            <circle cx="90" cy="50" r="2" fill="currentColor"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#circuit)" className="text-primary"/>
      </svg>

      {/* Content */}
      <div className="relative z-10 min-h-full flex flex-col">
        {/* Main Content */}
        <main className="flex-1 flex flex-col items-center justify-center px-6 py-8">
          <div className="max-w-4xl w-full space-y-8">
            {/* Hero Text */}
            <div className={`text-center space-y-4 transition-all duration-700 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <div className="mx-auto w-12 h-1 rounded-full bg-gradient-to-r from-primary to-cyan-500 mb-6" />
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-foreground tracking-tight">
                Accelerate Corporate Innovation
              </h1>
              <p className="text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                Connect strategy, new business models and startups to transform complex challenges into{' '}
                <span className="text-primary font-medium">real solutions</span>.
              </p>
            </div>

            {/* Feature highlights - same style as Auth */}
            <div className={`grid md:grid-cols-3 gap-4 transition-all duration-700 delay-100 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Zap className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">50+ AI Agents</p>
                  <p className="text-sm text-muted-foreground">Intelligent automation</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Network className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">100% Automated</p>
                  <p className="text-sm text-muted-foreground">End-to-end workflows</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Shield className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">10x Faster</p>
                  <p className="text-sm text-muted-foreground">Accelerated results</p>
                </div>
              </div>
            </div>

            {/* Featured Cards Row */}
            <div className={`grid grid-cols-1 lg:grid-cols-2 gap-4 transition-all duration-700 delay-150 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <Card 
                className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                onClick={handleAccessDocumentCenter}
              >
                <CardContent className="p-5 sm:p-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="p-3 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors shrink-0">
                      <Search className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-foreground text-base">Acesse a Central de Documentos</h3>
                      <p className="text-sm text-muted-foreground mt-1 leading-relaxed">Start a view metric, reports and track for content and marketing</p>
                    </div>
                  </div>
                  <Button className="bg-primary hover:bg-primary/90 w-full">
                    Central de Documentos <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </CardContent>
              </Card>

              <Card 
                className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                onClick={handleAccessAgentsBrain}
              >
                <CardContent className="p-5 sm:p-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="p-3 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors shrink-0">
                      <Bot className="w-6 h-6 text-primary" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-foreground text-base">AgentsBRAIN</h3>
                      <p className="text-sm text-muted-foreground mt-1 leading-relaxed">Search for information, analyze documents, and connect to platform projects quickly and accurately.</p>
                    </div>
                  </div>
                  <Button className="bg-primary hover:bg-primary/90 w-full">
                    AgentsBRAIN <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Action Cards */}
            <div className={`grid md:grid-cols-4 gap-4 transition-all duration-700 delay-200 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              {canCreateProjects && (
                <Card 
                  className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                  onClick={handleCreateProject}
                >
                  <CardContent className="p-6">
                    <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4 group-hover:bg-primary/20 transition-colors">
                      <Plus className="w-6 h-6 text-primary" />
                    </div>
                    <h3 className="font-semibold text-foreground mb-2">Create Project</h3>
                    <p className="text-sm text-muted-foreground mb-4">Start a new innovation project with AI tools</p>
                    <div className="flex items-center gap-1 text-sm text-primary font-medium">
                      Get Started <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card 
                className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                onClick={handleAccessDashboard}
              >
                <CardContent className="p-6">
                  <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4 group-hover:bg-primary/20 transition-colors">
                    <BarChart3 className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">Dashboard</h3>
                  <p className="text-sm text-muted-foreground mb-4">View metrics and track your project progress</p>
                  <div className="flex items-center gap-1 text-sm text-primary font-medium">
                    Access <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>

              <Card 
                className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                onClick={handleAccessBackoffice}
              >
                <CardContent className="p-6">
                  <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4 group-hover:bg-primary/20 transition-colors">
                    <Briefcase className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">Backoffice</h3>
                  <p className="text-sm text-muted-foreground mb-4">Manage settings, users and platform admin</p>
                  <div className="flex items-center gap-1 text-sm text-primary font-medium">
                    Manage <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>

              <Card 
                className="group cursor-pointer backdrop-blur-md bg-card/80 border-border/50 hover:border-primary/50 transition-all duration-200 hover:shadow-lg hover:shadow-primary/10"
                onClick={handleAccessMarketing}
              >
                <CardContent className="p-6">
                  <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4 group-hover:bg-primary/20 transition-colors">
                    <TrendingUp className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">Marketing Dashboard</h3>
                  <p className="text-sm text-muted-foreground mb-4">Start a view metrics, reports and track for content and marketing</p>
                  <div className="flex items-center gap-1 text-sm text-primary font-medium">
                    Access <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="text-center py-4 text-xs text-muted-foreground">
          © 2024 Brain · AI-Powered Innovation Platform
        </footer>
      </div>
    </div>
  );
};

export default Index;
