import { Users, Target, TrendingUp } from "lucide-react";

const FeatureHighlights = () => {
  const features = [
    {
      icon: <Users className="w-6 h-6" />,
      title: "19+ Specialized Agents",
      description: "Team of AI and innovation experts"
    },
    {
      icon: <Target className="w-6 h-6" />,
      title: "Team Collaboration",
      description: "Work in an integrated and collaborative way"
    },
    {
      icon: <TrendingUp className="w-6 h-6" />,
      title: "Measurable Results",
      description: "Track the impact of implemented innovations"
    }
  ];

  return (
    <section className="py-12 px-6">
      <div className="container mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          {features.map((feature, index) => (
            <div key={index} className="flex items-center gap-4 text-center md:text-left">
              <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center text-primary flex-shrink-0">
                {feature.icon}
              </div>
              <div>
                <h3 className="font-semibold text-foreground mb-1">
                  {feature.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default FeatureHighlights;