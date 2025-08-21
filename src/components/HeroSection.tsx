const HeroSection = () => {
  return (
    <section className="py-16 px-6">
      <div className="container mx-auto text-center max-w-4xl">
        <h1 className="text-[clamp(22px,5vw,56px)] sm:text-[clamp(28px,5vw,64px)] font-bold text-primary mb-6 leading-tight whitespace-nowrap">
          Accelerate Corporate Innovation
        </h1>
        
        <p className="text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
          Connect strategy, new business models and startups to transform
          complex challenges into real business solutions
        </p>
      </div>
    </section>
  );
};

export default HeroSection;