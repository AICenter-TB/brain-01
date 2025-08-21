import { Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";


const Header = () => {
  return (
    <header className="w-full border-b border-border bg-white shadow-sm">
      <div className="container mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          {/* Logo */}
          <Link to="/" aria-label="BRAIN — Bakery's repository for AI Network" className="flex items-center gap-2">
            <img
              src="/lovable-uploads/f081e0ad-c13d-4ec0-b477-7d600e6646b2.png"
              alt="BRAIN — Bakery's repository for AI Network"
              className="h-10 sm:h-12 w-auto"
            />
          </Link>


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