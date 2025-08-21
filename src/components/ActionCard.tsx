import { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";

interface ActionCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  buttonText: string;
  variant?: "primary" | "secondary";
  onClick?: () => void;
}

const ActionCard = ({ 
  icon, 
  title, 
  description, 
  buttonText, 
  variant = "secondary",
  onClick 
}: ActionCardProps) => {
  return (
    <Card className="group hover:shadow-card-hover transition-all duration-300 cursor-pointer h-full">
      <CardContent className="p-8 flex flex-col items-center text-center h-full">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-6 transition-transform group-hover:scale-110 ${
          variant === "primary" 
            ? "bg-accent text-accent-foreground" 
            : "bg-secondary text-secondary-foreground"
        }`}>
          {icon}
        </div>
        
        <h3 className="text-xl font-semibold text-foreground mb-3">
          {title}
        </h3>
        
        <p className="text-muted-foreground mb-8 flex-1">
          {description}
        </p>
        
        <Button 
          variant={variant === "primary" ? "accent" : "outline"}
          className="w-full group"
          onClick={onClick}
        >
          {buttonText}
          <ArrowRight className="w-4 h-4 ml-2 transition-transform group-hover:translate-x-1" />
        </Button>
      </CardContent>
    </Card>
  );
};

export default ActionCard;