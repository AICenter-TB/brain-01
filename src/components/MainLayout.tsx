import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Moon, Sun, User } from "lucide-react";
import brainLogoLight from "@/assets/brain-logo.png";
import brainLogoDark from "@/assets/brain-logo-dark.png";

interface MainLayoutProps {
  children: ReactNode;
  showHeader?: boolean;
}

export function MainLayout({ children, showHeader = true }: MainLayoutProps) {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex min-h-screen w-full bg-background">
      {user && <AppSidebar />}
      <div className="flex flex-1 flex-col">
        {showHeader && user && (
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            {/* Center Logo */}
            <div className="flex-1" />
            <Link to="/" className="absolute left-1/2 -translate-x-1/2">
              <img
                src={theme === "dark" ? brainLogoDark : brainLogoLight}
                alt="BRAIN"
                className="h-8 w-auto"
                style={{ imageRendering: "crisp-edges" }}
              />
            </Link>
            
            {/* Right side icons */}
            <div className="flex items-center gap-2">
              <NotificationsDropdown />
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button variant="ghost" size="sm" className="gap-2">
                <User className="h-4 w-4" />
                <span className="text-sm">{user?.email?.split("@")[0]}</span>
              </Button>
            </div>
          </header>
        )}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
