import { useState, useEffect, useCallback } from "react";
import { Plus, BarChart3, Briefcase, Moon, Sun, ArrowRight, Cpu, Zap, Network } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from 'next-themes';
import { Button } from "@/components/ui/button";
import { useUserProfile } from "@/hooks/useUserProfile";
import brainLogo from "@/assets/brain-logo.png";

const Index = () => {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { canCreateProjects } = useUserProfile();
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    setMouse({
      x: (e.clientX / window.innerWidth) * 100,
      y: (e.clientY / window.innerHeight) * 100,
    });
  }, []);

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [handleMouseMove]);
  
  const handleCreateProject = () => navigate("/projects/new");
  const handleAccessDashboard = () => navigate("/projects");
  const handleAccessBackoffice = () => navigate("/backoffice");

  return (
    <div className="h-screen w-screen bg-background overflow-hidden relative flex flex-col">
      {/* Animated gradient that follows mouse */}
      <div 
        className="fixed inset-0 z-0 opacity-30 pointer-events-none"
        style={{
          background: `radial-gradient(circle at ${mouse.x}% ${mouse.y}%, hsl(var(--primary) / 0.15) 0%, transparent 50%)`,
          transition: 'background 0.3s ease-out',
        }}
      />

      {/* Tech grid pattern */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <svg className="w-full h-full opacity-[0.03]">
          <defs>
            <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M 60 0 L 0 0 0 60" fill="none" stroke="currentColor" strokeWidth="1"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" className="text-foreground" />
        </svg>
      </div>

      {/* Animated circuit lines */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-0 w-full h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent animate-pulse" />
        <div className="absolute top-3/4 left-0 w-full h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute left-1/4 top-0 h-full w-px bg-gradient-to-b from-transparent via-primary/20 to-transparent animate-pulse" style={{ animationDelay: '0.5s' }} />
        <div className="absolute right-1/4 top-0 h-full w-px bg-gradient-to-b from-transparent via-cyan-500/20 to-transparent animate-pulse" style={{ animationDelay: '1.5s' }} />
      </div>

      {/* Floating particles */}
      {[...Array(20)].map((_, i) => (
        <div
          key={i}
          className="fixed w-1 h-1 bg-primary/30 rounded-full pointer-events-none animate-pulse"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 3}s`,
            animationDuration: `${2 + Math.random() * 2}s`,
          }}
        />
      ))}

      {/* Header */}
      <header className="relative z-20 flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="absolute inset-0 bg-primary/20 blur-xl rounded-full" />
            <img 
              src={brainLogo} 
              alt="Brain Logo" 
              className="h-10 w-auto relative z-10"
            />
          </div>
          <span className="text-xl font-bold bg-gradient-to-r from-foreground to-muted-foreground bg-clip-text text-transparent">
            Brain
          </span>
        </div>

        <Button 
          variant="ghost" 
          size="sm" 
          className="h-10 w-10 rounded-full bg-background/50 backdrop-blur-md border border-border/50 hover:bg-background/80"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 pb-8">
        {/* Hero Text */}
        <div className={`text-center mb-10 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-medium mb-4">
            <Cpu className="w-3 h-3" />
            AI-Powered Innovation Platform
          </div>
          
          <h1 className="text-3xl md:text-5xl font-bold mb-3 leading-tight">
            <span className="bg-gradient-to-r from-foreground via-primary to-cyan-400 bg-clip-text text-transparent">
              Accelerate Corporate
            </span>
            <br />
            <span className="bg-gradient-to-r from-cyan-400 to-primary bg-clip-text text-transparent">
              Innovation
            </span>
          </h1>
          
          <p className="text-muted-foreground text-sm md:text-base max-w-lg mx-auto">
            Connect strategy, new business models and startups to transform challenges into{' '}
            <span className="text-primary font-medium">real solutions</span>
          </p>
        </div>

        {/* Stats Row */}
        <div className={`flex gap-8 md:gap-16 mb-10 transition-all duration-1000 delay-200 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          {[
            { value: '50+', label: 'AI Agents', icon: Network },
            { value: '100%', label: 'Automated', icon: Zap },
            { value: '10x', label: 'Faster', icon: Cpu },
          ].map((stat, i) => (
            <div key={i} className="text-center group cursor-default">
              <stat.icon className="w-4 h-4 mx-auto mb-1 text-primary/60" />
              <div className="text-2xl md:text-3xl font-bold text-primary group-hover:scale-110 transition-transform">
                {stat.value}
              </div>
              <div className="text-xs text-muted-foreground">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Action Cards */}
        <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 max-w-4xl w-full transition-all duration-1000 delay-300 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
          {canCreateProjects && (
            <button
              onClick={handleCreateProject}
              className="group relative p-6 rounded-xl bg-gradient-to-br from-primary/10 to-primary/5 border border-primary/20 hover:border-primary/40 transition-all duration-300 hover:shadow-lg hover:shadow-primary/10 text-left"
            >
              <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative z-10">
                <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Plus className="w-5 h-5 text-primary" />
                </div>
                <h3 className="font-semibold text-foreground mb-1">Create Project</h3>
                <p className="text-xs text-muted-foreground mb-3">Start a new innovation project</p>
                <div className="flex items-center gap-1 text-xs text-primary font-medium">
                  Get Started <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </button>
          )}

          <button
            onClick={handleAccessDashboard}
            className="group relative p-6 rounded-xl bg-gradient-to-br from-cyan-500/10 to-cyan-500/5 border border-cyan-500/20 hover:border-cyan-500/40 transition-all duration-300 hover:shadow-lg hover:shadow-cyan-500/10 text-left"
          >
            <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <BarChart3 className="w-5 h-5 text-cyan-500" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">Dashboard</h3>
              <p className="text-xs text-muted-foreground mb-3">View metrics and track progress</p>
              <div className="flex items-center gap-1 text-xs text-cyan-500 font-medium">
                Access <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </button>

          <button
            onClick={handleAccessBackoffice}
            className="group relative p-6 rounded-xl bg-gradient-to-br from-violet-500/10 to-violet-500/5 border border-violet-500/20 hover:border-violet-500/40 transition-all duration-300 hover:shadow-lg hover:shadow-violet-500/10 text-left"
          >
            <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-violet-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative z-10">
              <div className="w-10 h-10 rounded-lg bg-violet-500/20 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                <Briefcase className="w-5 h-5 text-violet-500" />
              </div>
              <h3 className="font-semibold text-foreground mb-1">Backoffice</h3>
              <p className="text-xs text-muted-foreground mb-3">Manage settings and users</p>
              <div className="flex items-center gap-1 text-xs text-violet-500 font-medium">
                Manage <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </div>
            </div>
          </button>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 text-center py-4 text-xs text-muted-foreground">
        © 2024 Brain · AI-Powered Innovation
      </footer>
    </div>
  );
};

export default Index;
