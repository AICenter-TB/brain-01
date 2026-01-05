import { ReactNode } from "react";
import { useTheme } from "next-themes";
import { AppSidebar } from "./AppSidebar";
import { NotificationsDropdown } from "./NotificationsDropdown";
import { useAuth } from "@/hooks/useAuth";
import brainLogoLight from "@/assets/brain-logo.png";
import brainLogoDark from "@/assets/brain-logo-dark.png";

interface MainLayoutProps {
  children: ReactNode;
  showHeader?: boolean;
}

export function MainLayout({ children, showHeader = true }: MainLayoutProps) {
  const { user } = useAuth();
  const { theme } = useTheme();

  return (
    <div className="flex min-h-screen w-full bg-background">
      {user && <AppSidebar />}
      <div className="flex flex-1 flex-col">
        {showHeader && user && (
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/95 px-6 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            {/* Left spacer for balance */}
            <div className="w-24" />
            
            {/* Center logo */}
            <div className="flex items-center justify-center">
              <img
                src={theme === "dark" ? brainLogoDark : brainLogoLight}
                alt="BRAIN"
                className="h-8 w-auto"
              />
            </div>
            
            {/* Right side - notifications */}
            <div className="flex items-center gap-2 w-24 justify-end">
              <NotificationsDropdown />
            </div>
          </header>
        )}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
