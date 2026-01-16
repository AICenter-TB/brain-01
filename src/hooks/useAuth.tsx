import { createContext, useContext, useEffect, useState, ReactNode, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { logAuthEvent } from '@/hooks/useAuthLogs';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  userRoles: string[];
  rolesLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  isAdmin: () => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);

  const fetchUserRoles = async (userId: string) => {
    setRolesLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      if (error) {
        console.error('Error fetching user roles:', error);
        setUserRoles([]);
      } else {
        setUserRoles(data?.map(r => r.role) || []);
      }
    } catch (error) {
      console.error('Error fetching user roles:', error);
      setUserRoles([]);
    } finally {
      setRolesLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    let lastUserId: string | null = null;
    let hasLoggedInitialSession = false;

    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;
        
        // Log auth events
        if (event === 'SIGNED_IN' && session?.user && !hasLoggedInitialSession) {
          hasLoggedInitialSession = true;
          logAuthEvent(session.user.id, session.user.email || '', 'login');
        } else if (event === 'SIGNED_OUT' && lastUserId) {
          // We need to get email from the previous user state
          const previousEmail = user?.email || '';
          logAuthEvent(lastUserId, previousEmail, 'logout');
        }
        
        // Only update state if session actually changed
        setSession(session);
        setUser(session?.user ?? null);
        
        // Fetch roles only if user changed and not on initial load
        if (session?.user && session.user.id !== lastUserId) {
          lastUserId = session.user.id;
          setTimeout(() => {
            if (mounted) fetchUserRoles(session.user.id);
          }, 0);
        } else if (!session?.user) {
          lastUserId = null;
          setUserRoles([]);
          setRolesLoading(false);
        }
      }
    );

    // THEN check for existing session (this will trigger onAuthStateChange)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const isAdmin = () => {
    const hasAdminRole = userRoles.includes('admin');
    return hasAdminRole;
  };

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      return { error };
    } catch (error) {
      console.error('Sign in error:', error);
      return { error };
    }
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (error) {
      console.error('Sign out error:', error);
    }
  };

  const value: AuthContextType = {
    user,
    session,
    loading,
    userRoles,
    rolesLoading,
    signIn,
    signOut,
    isAdmin
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}