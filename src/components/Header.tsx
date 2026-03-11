import { Moon, Sun, LogOut, User, Settings, FolderKanban, LayoutDashboard, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import { useTheme } from "next-themes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { ProfileModal } from "@/components/ProfileModal";
import { useState } from "react";
import brainLogoLight from "@/assets/brain-logo.png";
import brainLogoDark from "@/assets/brain-logo-dark.png";

const Header = () => {
  const { isAuthenticated, userProfile, signOut, isAdmin } = useSecureAuth();
  const { canAccessPMDashboard } = useSystemPermissions();
  const { theme, setTheme } = useTheme();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState("profile");

  const handleSignOut = () => {
    signOut();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Logo */}
          <Link 
            to="/" 
            aria-label="BRAIN — Bakery's repository for AI Network" 
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <img
              src={theme === 'dark' ? brainLogoDark : brainLogoLight}
              alt="BRAIN — Bakery's repository for AI Network"
              className="h-8 sm:h-10 w-auto transition-none"
              style={{ imageRendering: 'crisp-edges' }}
            />
          </Link>

          {/* Navigation */}
          <div className="flex items-center gap-2">
            {/* Notifications - only show when logged in */}
            {isAuthenticated && <NotificationsDropdown />}
            
            {/* Support Button - Teams */}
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
            
            {/* Theme Toggle */}
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-9 w-9"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
              <span className="sr-only">Alternar tema</span>
            </Button>
            
            
            {isAuthenticated ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="flex items-center gap-2 h-9 px-3">
                    <User className="h-4 w-4" />
                    <span className="hidden sm:inline-block text-sm font-medium">
                      {userProfile?.displayName || userProfile?.email?.split('@')[0] || "User"}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  {/* User info section - clickable to open profile */}
                  <div 
                    className="px-2 py-2 cursor-pointer hover:bg-accent rounded-sm transition-colors"
                    onClick={() => setProfileModalOpen(true)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{userProfile?.displayName || userProfile?.email?.split('@')[0] || "User"}</span>
                        <span className="text-xs text-muted-foreground">{userProfile?.email || ""}</span>
                      </div>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => {
                    setProfileModalOpen(true);
                    setProfileTab("projects");
                  }}>
                    <FolderKanban className="mr-2 h-4 w-4" />
                    My Projects
                  </DropdownMenuItem>
                  {(isAdmin() || canAccessPMDashboard) && (
                    <>
                      <DropdownMenuSeparator />
                      {isAdmin() && (
                        <DropdownMenuItem asChild>
                          <Link to="/admin" className="w-full">
                            <Settings className="mr-2 h-4 w-4" />
                            Admin Panel
                          </Link>
                        </DropdownMenuItem>
                      )}
                      {canAccessPMDashboard && (
                        <DropdownMenuItem asChild>
                          <Link to="/pm-dashboard" className="w-full">
                            <LayoutDashboard className="mr-2 h-4 w-4" />
                            PM/PO Dashboard
                          </Link>
                        </DropdownMenuItem>
                      )}
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem 
                    onClick={handleSignOut} 
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button 
                variant="default" 
                size="sm"
                asChild
                className="h-9"
              >
                <Link to="/auth">Sign In</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
      
      <ProfileModal 
        open={profileModalOpen} 
        onOpenChange={(open) => {
          setProfileModalOpen(open);
          if (!open) setProfileTab("profile");
        }}
        defaultTab={profileTab}
      />
    </header>
  );
};

export default Header;