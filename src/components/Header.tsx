import { Moon, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

const Header = () => {
  const { user, signOut } = useAuth();

  const handleSignOut = () => {
    signOut();
  };

  return (
    <header className="w-full border-b border-border bg-background shadow-sm">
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
            
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  Olá {user.email}
                </span>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={handleSignOut}
                  className="border-border text-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Sair
                </Button>
              </div>
            ) : (
              <Button 
                variant="outline" 
                size="sm" 
                asChild
                className="border-border text-foreground hover:bg-accent hover:text-accent-foreground transition-all duration-200"
              >
                <Link to="/auth">Login</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Header;