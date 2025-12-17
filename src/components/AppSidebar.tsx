import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useUserProfile } from "@/hooks/useUserProfile";
import { supabase } from "@/integrations/supabase/client";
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
  ExternalLink,
} from "lucide-react";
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
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut, isAdmin } = useAuth();
  const { canAccessPMDashboard } = useUserProfile();
  const { theme, setTheme } = useTheme();

  // Fetch user's recent projects
  const { data: recentProjects } = useQuery({
    queryKey: ['sidebar-projects', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome, cliente')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(5);
      if (error) throw error;
      return data || [];
    },
    enabled: !!user?.id,
  });

  const navItems: NavItem[] = [
    {
      title: "Create Project",
      icon: Plus,
      href: "/projects/new",
      show: true,
    },
    {
      title: "Dashboard",
      icon: LayoutDashboard,
      href: "/",
      show: true,
    },
    {
      title: "My Projects",
      icon: FolderKanban,
      href: "/projects",
      show: true,
      hasSubmenu: true,
    },
    {
      title: "BackOffice",
      icon: Briefcase,
      href: "/backoffice",
      show: true,
    },
    {
      title: "PM/PO Dashboard",
      icon: LayoutDashboard,
      href: "/pm-dashboard",
      show: canAccessPMDashboard,
    },
    {
      title: "Admin Panel",
      icon: Settings,
      href: "/admin",
      show: isAdmin(),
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

    // Special handling for Create Project - prominent button
    if (isCreateProject) {
      const createButton = (
        <Link
          to={item.href}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 mb-2",
            "bg-primary text-primary-foreground shadow-md hover:bg-primary/90 hover:shadow-lg"
          )}
        >
          <Icon className="h-5 w-5 shrink-0" />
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

    // Special handling for My Projects with submenu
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
            <Link
              to="/projects"
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
            >
              <span>View All Projects</span>
            </Link>
            {recentProjects && recentProjects.length > 0 && (
              <>
                <div className="px-3 py-1 text-xs text-muted-foreground/60 font-medium">
                  Recent Projects
                </div>
                {recentProjects.map((project) => (
                  <Link
                    key={project.id}
                    to={`/projects/${project.id}`}
                    className="flex items-center gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors group"
                  >
                    <span className="truncate flex-1">{project.nome}</span>
                    <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                ))}
              </>
            )}
          </CollapsibleContent>
        </Collapsible>
      );
    }

    const linkContent = (
      <Link
        to={item.href}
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

  if (!user) return null;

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

        {/* Profile */}
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <Link
                to="#"
                className="flex items-center justify-center rounded-lg h-10 text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                <User className="h-5 w-5" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">Profile</TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="h-5 w-5" />
            </div>
            <div className="flex-1 truncate">
              <p className="text-sm font-medium text-foreground truncate">
                {user.email?.split("@")[0]}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {user.email}
              </p>
            </div>
          </div>
        )}

        {/* Sign Out */}
        {collapsed ? (
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="w-full h-10 flex items-center justify-center text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => signOut()}
              >
                <LogOut className="h-5 w-5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Sign Out</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 px-3 py-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => signOut()}
          >
            <div className="flex items-center justify-center w-8">
              <LogOut className="h-5 w-5" />
            </div>
            <span>Sign Out</span>
          </Button>
        )}

      </div>
    </aside>
  );
}
