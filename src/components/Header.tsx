import { Search, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const Header = () => {
  return (
    <header className="w-full border-b border-border bg-white shadow-sm">
      <div className="container mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
              <span className="text-accent-foreground font-bold text-sm">B</span>
            </div>
            <span className="text-xl font-bold text-foreground">BRAIN</span>
            <span className="text-xs text-muted-foreground ml-1">BUSINESS DEVELOPMENT & AI</span>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-md mx-8">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
              <Input 
                placeholder="Buscar..." 
                className="pl-10 bg-background border-border"
              />
            </div>
          </div>

          {/* Navigation */}
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm">
              <Moon className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="sm" className="border-border text-foreground hover:bg-accent hover:text-white hover:border-accent transition-all duration-200">
              Login
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;