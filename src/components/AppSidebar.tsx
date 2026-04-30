import { useEffect, useState } from "react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useSystemPermissions } from "@/hooks/useSystemPermissions";
import {
  Plus,
  LayoutDashboard,
  Briefcase,
  FolderKanban,
  User,
  LogOut,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Moon,
  Sun,
  BookOpen,
  Brain,
  Presentation,
  HelpCircle,
  LifeBuoy,
} from "lucide-react";
import { ChatGptIcon } from "@/components/icons/ChatGptIcon";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProfileModal } from "@/components/ProfileModal";
import brainLogoLight from "@/assets/brain-logo.png";
import brainLogoDark from "@/assets/brain-logo-dark.png";

interface NavItem {
  title: string;
  icon: React.ElementType;
  href: string;
  show: boolean;
  hasSubmenu?: boolean;
}

export function AppSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, userProfile, signOut } = useSecureAuth();
  const { 
    canCreateProject, 
    canAccessPMDashboard, 
    canAccessBackoffice, 
    canAccessAdminPanel,
    canAccessOtherProjects,
    canAccessMyProjects,
    canExecuteFullSearch
  } = useSystemPermissions();
  const { theme, setTheme } = useTheme();

  // Guarantee sidebar collapses when entering Admin or Knowledge Management (route-based).
  useEffect(() => {
    if (location.pathname.startsWith("/admin") || location.pathname.startsWith("/conhecimento")) {
      setCollapsed(true);
    }
  }, [location.pathname]);

  const navItems: NavItem[] = [
    {
      title: "Create Project",
      icon: Plus,
      href: "/projects/new",
      show: canCreateProject,
    },
    {
      title: "Homepage",
      icon: LayoutDashboard,
      href: "/",
      show: true,
    },
    {
      title: "Projects",
      icon: FolderKanban,
      href: "/projects",
      show: true,
      hasSubmenu: true,
    },
    {
      title: "Chat-GPT",
      icon: ChatGptIcon,
      href: "/chat-brain",
      show: true,
    },
    {
      title: "Slides",
      icon: Presentation,
      href: "/slides",
      show: true,
    },
    {
      title: "BackOffice",
      icon: Briefcase,
      href: "/backoffice",
      show: canAccessBackoffice,
    },
    {
      title: "PM/PO Dashboard",
      icon: LayoutDashboard,
      href: "/pm-dashboard",
      show: canAccessPMDashboard,
    },
    {
      title: "Marketing",
      icon: LayoutDashboard,
      href: "/marketing",
      show: false,
    },
    {
      title: "Features",
      icon: BookOpen,
      href: "/features",
      show: false,
    },
    {
      title: "Help Center",
      icon: HelpCircle,
      href: "/faq",
      show: true,
    },
    {
      title: "Support",
      icon: LifeBuoy,
      href: "/support",
      show: true,
    },
    {
      title: "Admin Panel",
      icon: Settings,
      href: "/admin",
      show: canAccessAdminPanel,
    },
  ];

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/";
    // For /projects, only match exact /projects, not /projects/new
    if (path === "/projects") {
      return location.pathname === "/projects" || 
             (location.pathname.startsWith("/projects/") && !location.pathname.startsWith("/projects/new"));
    }
    return location.pathname.startsWith(path);
  };

  const NavLink = ({ item }: { item: NavItem }) => {
    const active = isActive(item.href);
    const Icon = item.icon;
    const isCreateProject = item.href === "/projects/new";

    // Special handling for Create Project - prominent button with solid background
    if (isCreateProject) {
      const createButton = (
        <Link
          to={item.href}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 mb-2",
            "bg-transparent border-2 border-primary text-primary hover:bg-primary/10"
          )}
        >
          <Icon className="h-5 w-5 shrink-0 text-primary" />
          {!collapsed && <span className="truncate">{item.title}</span>}
        </Link>
      );

      if (collapsed) {
        return (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>{createButton}</TooltipTrigger>
            <TooltipContent side="right" className="font-medium">
              {item.title}
            </TooltipContent>
          </Tooltip>
        );
      }

      return createButton;
    }

    // Special handling for Projects with submenu
    if (item.hasSubmenu && !collapsed) {
      return (
        <Collapsible open={projectsOpen} onOpenChange={setProjectsOpen}>
          <CollapsibleTrigger asChild>
            <button
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 w-full",
                active
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <Icon className={cn("h-5 w-5 shrink-0", active && "text-primary-foreground")} />
              <span className="truncate flex-1 text-left">{item.title}</span>
              <ChevronDown className={cn(
                "h-4 w-4 transition-transform duration-200",
                projectsOpen && "rotate-180"
              )} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pl-4 mt-1 space-y-1">
            {canAccessMyProjects && (
              <Link
                to="/my-projects"
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                <span>My Projects</span>
              </Link>
            )}
            {canAccessOtherProjects && (
              <Link
                to="/projects"
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                <span>View All Projects</span>
              </Link>
            )}
          </CollapsibleContent>
        </Collapsible>
      );
    }

    // Collapse sidebar when clicking Admin Panel
    const handleClick = () => {
      if (item.href === "/admin") {
        setCollapsed(true);
      }
    };

    const linkContent = (
      <Link
        to={item.href}
        onClick={handleClick}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
          active
            ? "bg-primary text-primary-foreground shadow-md"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
        )}
      >
        <Icon className={cn("h-5 w-5 shrink-0", active && "text-primary-foreground")} />
        {!collapsed && <span className="truncate">{item.title}</span>}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
          <TooltipContent side="right" className="font-medium">
            {item.title}
          </TooltipContent>
        </Tooltip>
      );
    }

    return linkContent;
  };

  if (!isAuthenticated) return null;

  return (
    <aside
      className={cn(
        "sticky top-0 z-40 flex h-screen flex-col border-r border-border bg-sidebar-background transition-all duration-300",
        collapsed ? "w-[68px]" : "w-64"
      )}
    >
      {/* Header with Logo */}
      <div className={cn(
        "relative flex items-center border-b border-sidebar-border h-14",
        collapsed ? "justify-center px-2" : "justify-between px-4"
      )}>
        <Link to="/" className="flex items-center justify-center">
          {collapsed ? (
            <img
              src="/favicon.png"
              alt="BRAIN"
              className={cn(
                "h-7 w-7 object-contain transition-all duration-300",
                theme === "dark" && "brightness-0 invert"
              )}
            />
          ) : (
            <img
              src={theme === "dark" ? brainLogoDark : brainLogoLight}
              alt="BRAIN"
              className="h-10 w-auto transition-all duration-300"
              style={{ imageRendering: "crisp-edges" }}
            />
          )}
        </Link>
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="absolute -right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-sidebar-background border border-sidebar-border shadow-sm hover:bg-accent"
                onClick={() => setCollapsed(false)}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Expand</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setCollapsed(true)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems
          .filter((item) => item.show)
          .map((item) => (
            <NavLink key={item.href} item={item} />
          ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-sidebar-border p-3 space-y-1">
        {/* Theme Toggle */}
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="w-full h-10 flex items-center justify-center"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              >
                {theme === "dark" ? (
                  <Sun className="h-5 w-5" />
                ) : (
                  <Moon className="h-5 w-5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {theme === "dark" ? "Light Mode" : "Dark Mode"}
            </TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 px-3 py-2.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <div className="flex items-center justify-center w-8">
              {theme === "dark" ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </div>
            <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
          </Button>
        )}

        {/* Profile with Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            {collapsed ? (
              <button
                className="flex items-center justify-center rounded-lg h-10 w-full text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                <Avatar className="h-7 w-7">
                  <AvatarImage src={userProfile?.fotoPerfil || undefined} alt={userProfile?.displayName || "User"} />
                  <AvatarFallback className="bg-primary/10 text-primary text-xs">
                    {(userProfile?.displayName || userProfile?.email || "U").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </button>
            ) : (
              <button className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm w-full hover:bg-accent transition-colors">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={userProfile?.fotoPerfil || undefined} alt={userProfile?.displayName || "User"} />
                  <AvatarFallback className="bg-primary/10 text-primary text-sm">
                    {(userProfile?.displayName || userProfile?.email || "U").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 truncate text-left">
                  <p className="text-sm font-medium text-foreground truncate">
                    {userProfile?.displayName || userProfile?.email?.split("@")[0] || "User"}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {userProfile?.email || ""}
                  </p>
                </div>
              </button>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="end" className="w-56">
            <DropdownMenuItem onClick={() => setProfileModalOpen(true)}>
              <User className="mr-2 h-4 w-4" />
              My Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/my-projects")}>
              <FolderKanban className="mr-2 h-4 w-4" />
              My Projects
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem 
              onClick={() => setLogoutDialogOpen(true)}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Version info */}
        {!collapsed && (
          <div className="pt-1 px-3 text-center">
            <p className="text-[9px] text-muted-foreground/50 select-none">v1.0.6</p>
          </div>
        )}

        <ProfileModal 
          open={profileModalOpen} 
          onOpenChange={setProfileModalOpen} 
        />

        {/* Logout Confirmation Dialog */}
        <AlertDialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Sign out of your account?</AlertDialogTitle>
              <AlertDialogDescription>
                You will need to sign in again to access your projects and data.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction 
                onClick={() => signOut()}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Sign Out
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

      </div>
    </aside>
  );
}
