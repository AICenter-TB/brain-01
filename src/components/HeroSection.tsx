const HeroSection = () => {
  return (
    <section className="py-16 px-6">
      <div className="container mx-auto text-center flex flex-col items-center">
        <h1 className="whitespace-nowrap leading-tight tracking-tight text-foreground text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
          Accelerate Corporate Innovation
        </h1>
        
        <p className="text-xl text-muted-foreground max-w-3xl text-center leading-relaxed">
          Connect strategy, new business models and startups to transform
          complex challenges into real business solutions
        </p>
      </div>
    </section>
  );
};

export default HeroSection;