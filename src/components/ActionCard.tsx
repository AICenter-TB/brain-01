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
    <Card className="group transition-all duration-300 ease-out cursor-pointer h-full hover:scale-[1.015] hover:shadow-xl border border-border bg-card">
      <CardContent className="p-8 flex flex-col items-center text-center h-full">
        <div className="w-16 h-16 rounded-full flex items-center justify-center mb-6 transition-transform group-hover:scale-110 bg-secondary text-secondary-foreground">
          {icon}
        </div>
        
        <h3 className="text-xl font-bold text-foreground mb-3">
          {title}
        </h3>
        
        <p className="text-muted-foreground mb-8 flex-1">
          {description}
        </p>
        
        <Button 
          variant="outline"
          className={`w-full group border-border text-foreground bg-background hover:bg-accent hover:text-accent-foreground hover:border-accent transition-all duration-200 ${
            variant === "primary" 
              ? "group-hover:bg-accent group-hover:text-accent-foreground group-hover:border-accent" 
              : ""
          }`}
          onClick={onClick}
        >
          {buttonText}
          <span className="transition-transform group-hover:translate-x-1">
            <ArrowRight className="w-4 h-4 ml-2" />
          </span>
        </Button>
      </CardContent>
    </Card>
  );
};

export default ActionCard;