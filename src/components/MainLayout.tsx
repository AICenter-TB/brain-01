import { ReactNode } from "react";
import { AppSidebar } from "./AppSidebar";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { usePageAccessTracker } from "@/hooks/usePageAccessTracker";
import { Button } from "./ui/button";
import { HelpCircle } from "lucide-react";

interface MainLayoutProps {
  children: ReactNode;
  showHeader?: boolean;
}

export function MainLayout({ children, showHeader = true }: MainLayoutProps) {
  const { isAuthenticated, user, userProfile } = useSecureAuth();

  // Rastrear acesso às páginas
  usePageAccessTracker(
    user?.id || null,
    userProfile?.email || user?.email || null,
    isAuthenticated
  );

  return (
    <div className="flex min-h-screen w-full bg-background">
      {isAuthenticated && <AppSidebar />}
      <div className="flex flex-1 flex-col">
        {showHeader && isAuthenticated && (
          <header className="sticky top-0 z-30 flex h-14 items-center justify-end border-b border-border bg-background/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="flex items-center gap-2">
              <NotificationsDropdown />
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-9 w-9"
                onClick={() => window.open('https://teams.microsoft.com/l/chat/0/0?users=support@bakery.com', '_blank')}
                title="Support"
              >
                <HelpCircle className="h-4 w-4" />
                <span className="sr-only">Support</span>
              </Button>
            </div>
          </header>
        )}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
