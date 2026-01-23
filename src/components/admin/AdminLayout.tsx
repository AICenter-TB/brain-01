import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { 
  LayoutDashboard, 
  Users, 
  Bot, 
  Settings,
  LogOut,
  ShieldCheck,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { useState } from 'react';

interface AdminLayoutProps {
  children: React.ReactNode;
}

  const navigation = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'Users', href: '/admin/users', icon: Users },
  { name: 'AI Center', href: '/admin/ai-center', icon: Bot },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
];

export default function AdminLayout({ children }: AdminLayoutProps) {
  const location = useLocation();
  const { signOut } = useSecureAuth();
  const [collapsed, setCollapsed] = useState(true);

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        {/* Sidebar */}
        <div className={cn('bg-card border-r relative', collapsed ? 'w-16' : 'w-64')}>
          <div className={cn('flex h-16 items-center border-b', collapsed ? 'px-2 justify-center' : 'px-6 justify-between')}>
            <div className={cn('flex items-center gap-2', collapsed && 'justify-center')}>
              <ShieldCheck className="h-5 w-5 text-primary" />
              {!collapsed && <h2 className="text-lg font-semibold">Admin Panel</h2>}
            </div>
            {!collapsed && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setCollapsed(true)}
                className="h-9 w-9"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
            {collapsed && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setCollapsed(false)}
                className="h-9 w-9"
                aria-label="Expand sidebar"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
          <nav className={cn('space-y-2', collapsed ? 'p-2' : 'p-4')}>
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={cn(
                    'flex items-center space-x-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {!collapsed && <span>{item.name}</span>}
                </Link>
              );
            })}
          </nav>
          <div className={cn('absolute bottom-4', collapsed ? 'left-2 right-2' : 'left-4 right-4')}>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => signOut()}
            >
              <LogOut className="mr-2 h-4 w-4" />
              {!collapsed && 'Sign Out'}
            </Button>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1">
          <div className="p-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
