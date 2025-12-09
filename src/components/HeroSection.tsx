import { useEffect, useState } from 'react';

interface HeroSectionProps {
  mouse?: { x: number; y: number };
}

const HeroSection = ({ mouse = { x: 0, y: 0 } }: HeroSectionProps) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  return (
    <section className="relative py-24 px-6 overflow-hidden">
      {/* Animated gradient background overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/50 to-background pointer-events-none" />
      
      {/* Floating geometric elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div 
          className="absolute top-20 left-[10%] w-2 h-2 bg-primary/30 rounded-full animate-pulse"
          style={{ 
            transform: `translate(${mouse.x * 0.02}px, ${mouse.y * 0.02}px)`,
            transition: 'transform 0.3s ease-out'
          }}
        />
        <div 
          className="absolute top-40 right-[15%] w-3 h-3 bg-cyan-500/40 rounded-full animate-pulse"
          style={{ 
            animationDelay: '0.5s',
            transform: `translate(${mouse.x * -0.03}px, ${mouse.y * -0.03}px)`,
            transition: 'transform 0.3s ease-out'
          }}
        />
        <div 
          className="absolute bottom-32 left-[20%] w-1.5 h-1.5 bg-purple-500/50 rounded-full animate-pulse"
          style={{ 
            animationDelay: '1s',
            transform: `translate(${mouse.x * 0.015}px, ${mouse.y * 0.015}px)`,
            transition: 'transform 0.3s ease-out'
          }}
        />
        <div 
          className="absolute bottom-20 right-[25%] w-2.5 h-2.5 bg-pink-500/30 rounded-full animate-pulse"
          style={{ 
            animationDelay: '1.5s',
            transform: `translate(${mouse.x * -0.025}px, ${mouse.y * -0.025}px)`,
            transition: 'transform 0.3s ease-out'
          }}
        />
      </div>

      <div className="container mx-auto text-center flex flex-col items-center relative z-10">
        {/* Glowing badge */}
        <div 
          className={`mb-8 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}
          style={{ transitionDelay: '200ms' }}
        >
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium backdrop-blur-sm">
            <span className="w-2 h-2 bg-primary rounded-full animate-pulse" />
            AI-Powered Innovation Platform
          </span>
        </div>

        {/* Main headline with gradient */}
        <h1 
          className={`leading-tight tracking-tight text-[clamp(28px,5vw,64px)] font-bold mb-6 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
          style={{ transitionDelay: '400ms' }}
        >
          <span className="bg-gradient-to-r from-foreground via-primary to-cyan-400 bg-clip-text text-transparent">
            Accelerate Corporate
          </span>
          <br />
          <span className="bg-gradient-to-r from-cyan-400 via-purple-500 to-pink-500 bg-clip-text text-transparent">
            Innovation
          </span>
        </h1>
        
        {/* Subheadline */}
        <p 
          className={`text-lg md:text-xl text-muted-foreground max-w-3xl text-center leading-relaxed mb-10 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
          style={{ transitionDelay: '600ms' }}
        >
          Connect strategy, new business models and startups to transform
          complex challenges into{' '}
          <span className="text-primary font-medium">real business solutions</span>
        </p>

        {/* Animated stats */}
        <div 
          className={`flex flex-wrap justify-center gap-8 md:gap-16 transition-all duration-1000 ${isVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}
          style={{ transitionDelay: '800ms' }}
        >
          <div className="text-center group">
            <div className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-primary to-cyan-400 bg-clip-text text-transparent group-hover:scale-110 transition-transform">
              50+
            </div>
            <div className="text-sm text-muted-foreground mt-1">AI Agents</div>
          </div>
          <div className="text-center group">
            <div className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent group-hover:scale-110 transition-transform">
              100%
            </div>
            <div className="text-sm text-muted-foreground mt-1">Automated</div>
          </div>
          <div className="text-center group">
            <div className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent group-hover:scale-110 transition-transform">
              10x
            </div>
            <div className="text-sm text-muted-foreground mt-1">Faster</div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
