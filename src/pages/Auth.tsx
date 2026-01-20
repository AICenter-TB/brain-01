import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSecureAuth } from '@/hooks/useSecureAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, Moon, Sun, ArrowLeft, Zap, Shield, Network, Eye, EyeOff } from 'lucide-react';
import { useTheme } from 'next-themes';
import { supabase } from '@/integrations/supabase/client';
import { InlineMessage } from '@/components/ui/inline-message';
import brainLogoLight from "@/assets/brain-logo.png";
import brainLogoDark from "@/assets/brain-logo-dark.png";

interface FeedbackMessage {
  type: 'destructive' | 'success' | 'info' | 'warning';
  message: string;
}

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  
  // Usar useSecureAuth (arquitetura keyless)
  const { signIn, isAuthenticated, loading } = useSecureAuth();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();

  // Redirecionar se já autenticado
  useEffect(() => {
    if (!loading && isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, loading, navigate]);

  // Clear feedback when switching between login and recovery
  useEffect(() => {
    setFeedback(null);
  }, [showRecovery]);

  /**
   * Login via auth-proxy (arquitetura keyless)
   * O frontend NUNCA recebe o JWT real, apenas tokens opacos
   */
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setFeedback(null);
    setIsLoading(true);
    
    const { error } = await signIn(email, password);
    
    if (error) {
      setFeedback({
        type: 'destructive',
        message: getAuthErrorMessage(error.message || error)
      });
    }
    setIsLoading(false);
  };

  /**
   * Recuperação de senha via password-recovery-api (arquitetura keyless)
   * Não expõe chaves do Supabase no frontend
   */
  const handlePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recoveryEmail) return;
    setFeedback(null);
    setIsLoading(true);
    
    try {
      const response = await supabase.functions.invoke('password-recovery-api', {
        body: { 
          action: 'request_reset',
          email: recoveryEmail,
        },
      });
      
      if (response.error) {
        setFeedback({
          type: 'destructive',
          message: getAuthErrorMessage(response.error.message || 'Recovery failed')
        });
      } else {
        setFeedback({
          type: 'success',
          message: 'If this email is registered, you will receive recovery instructions.'
        });
        setRecoveryEmail('');
      }
    } catch (error: any) {
      setFeedback({
        type: 'destructive',
        message: 'An error occurred. Please try again.'
      });
    }
    
    setIsLoading(false);
  };

  // Helper function to translate common auth errors to user-friendly English messages
  function getAuthErrorMessage(errorMessage: string): string {
    const errorMap: Record<string, string> = {
      'Invalid login credentials': 'Invalid email or password. Please try again.',
      'invalid login credentials': 'Invalid email or password. Please try again.',
      'Credenciais inválidas': 'Invalid email or password. Please try again.',
      'Email not confirmed': 'Please verify your email address before signing in.',
      'User not found': 'No account found with this email address.',
      'Invalid email': 'Please enter a valid email address.',
      'Password should be at least 6 characters': 'Password must be at least 6 characters long.',
      'Email rate limit exceeded': 'Too many attempts. Please try again later.',
      'Muitas tentativas': 'Too many attempts. Please wait a few minutes.',
      'User already registered': 'An account with this email already exists.',
      'Signup disabled': 'New registrations are currently disabled.',
      'Login failed': 'Login failed. Please check your credentials.',
    };

    // Check if error message contains any of the known patterns
    for (const [key, value] of Object.entries(errorMap)) {
      if (errorMessage.toLowerCase().includes(key.toLowerCase())) {
        return value;
      }
    }

    // Default fallback for unknown errors
    return 'An error occurred. Please try again.';
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-background">
      {/* Animated background grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--border)/0.3)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.3)_1px,transparent_1px)] bg-[size:60px_60px]" />
      
      {/* Gradient orbs */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse" />
      <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-primary/15 rounded-full blur-3xl animate-pulse delay-700" />
      <div className="absolute top-1/2 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl animate-pulse delay-1000" />
      
      {/* Circuit lines decoration */}
      <svg className="absolute inset-0 w-full h-full opacity-5" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="circuit" x="0" y="0" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M10 10 L50 10 L50 50 L90 50" fill="none" stroke="currentColor" strokeWidth="0.5"/>
            <circle cx="10" cy="10" r="2" fill="currentColor"/>
            <circle cx="50" cy="50" r="2" fill="currentColor"/>
            <circle cx="90" cy="50" r="2" fill="currentColor"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#circuit)" className="text-primary"/>
      </svg>

      <div className="relative z-10 min-h-screen flex">
        {/* Left side - Branding */}
        <div className="hidden lg:flex lg:w-1/2 flex-col justify-center items-center p-12 relative">
          <div className="max-w-md text-center space-y-8">
            <img 
              src={theme === 'dark' ? brainLogoDark : brainLogoLight} 
              alt="BRAIN — Bakery's repository for AI Network" 
              className="h-20 w-auto mx-auto mb-8"
            />
            <h1 className="text-4xl font-bold text-foreground tracking-tight">
              Accelerate Corporate Innovation
            </h1>
            <p className="text-lg text-muted-foreground leading-relaxed">
              Connect strategy, new business models and startups to transform complex challenges into real solutions.
            </p>
            
            {/* Feature highlights */}
            <div className="grid gap-4 mt-8">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Zap className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">AI-Powered Agents</p>
                  <p className="text-sm text-muted-foreground">Intelligent automation for your projects</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Network className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">Connected Ecosystem</p>
                  <p className="text-sm text-muted-foreground">Seamless integration across all stages</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-card/50 backdrop-blur-sm border border-border/50">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Shield className="w-5 h-5 text-primary" />
                </div>
                <div className="text-left">
                  <p className="font-medium text-foreground">Enterprise Security</p>
                  <p className="text-sm text-muted-foreground">Your data protected at all times</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right side - Login form */}
        <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md space-y-6">
            {/* Theme Toggle */}
            <div className="flex justify-end">
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-9 w-9 rounded-full bg-card/50 backdrop-blur-sm border border-border/50 hover:bg-card" 
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span className="sr-only">Alternar tema</span>
              </Button>
            </div>
            
            {/* Logo for mobile */}
            <div className="flex items-center justify-center lg:hidden mb-4">
              <img 
                src={theme === 'dark' ? brainLogoDark : brainLogoLight} 
                alt="BRAIN — Bakery's repository for AI Network" 
                className="h-14 w-auto"
              />
            </div>

            <Card className="backdrop-blur-md bg-card/80 border-border/50 shadow-2xl">
              <CardHeader className="text-center pb-2">
                <div className="mx-auto w-12 h-1 rounded-full bg-gradient-to-r from-primary to-cyan-500 mb-4" />
                <CardTitle className="text-2xl font-bold">
                  {showRecovery ? 'Recover Password' : 'Welcome Back'}
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  {showRecovery 
                    ? 'Enter your email to receive recovery instructions'
                    : 'Sign in with your authorized credentials'
                  }
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                {showRecovery ? (
                  <form onSubmit={handlePasswordRecovery} className="space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="recoveryEmail" className="text-sm font-medium">Email</Label>
                      <Input 
                        id="recoveryEmail" 
                        type="email" 
                        placeholder="your@email.com" 
                        value={recoveryEmail} 
                        onChange={e => setRecoveryEmail(e.target.value)} 
                        required 
                        className="h-11 bg-background/50 border-border/50 focus:border-primary transition-colors"
                      />
                    </div>
                    <div className="space-y-3 pt-2">
                      <Button 
                        type="submit" 
                        className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-medium transition-all duration-200 hover:shadow-lg hover:shadow-primary/25" 
                        disabled={isLoading || !recoveryEmail}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Sending...
                          </>
                        ) : (
                          'Send Recovery Email'
                        )}
                      </Button>
                      
                      {/* Inline feedback message */}
                      {feedback && (
                        <InlineMessage 
                          variant={feedback.type} 
                          message={feedback.message}
                          onDismiss={() => setFeedback(null)}
                        />
                      )}
                      
                      <Button 
                        type="button" 
                        variant="ghost" 
                        className="w-full h-10 text-muted-foreground hover:text-foreground" 
                        onClick={() => setShowRecovery(false)}
                      >
                        <ArrowLeft className="w-4 h-4 mr-2" />
                        Back to Login
                      </Button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleSignIn} className="space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="email" className="text-sm font-medium">Email</Label>
                      <Input 
                        id="email" 
                        type="email" 
                        placeholder="your@email.com" 
                        value={email} 
                        onChange={e => setEmail(e.target.value)} 
                        required 
                        className="h-11 bg-background/50 border-border/50 focus:border-primary transition-colors"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="password" className="text-sm font-medium">Password</Label>
                      <div className="relative">
                        <Input 
                          id="password" 
                          type={showPassword ? 'text' : 'password'} 
                          placeholder="••••••••" 
                          value={password} 
                          onChange={e => setPassword(e.target.value)} 
                          required 
                          className="h-11 bg-background/50 border-border/50 focus:border-primary transition-colors pr-10"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="absolute right-0 top-0 h-11 px-3 py-2 hover:bg-transparent text-muted-foreground hover:text-foreground"
                          onClick={() => setShowPassword(!showPassword)}
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          <span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-3 pt-2">
                      <Button 
                        type="submit" 
                        className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-medium transition-all duration-200 hover:shadow-lg hover:shadow-primary/25" 
                        disabled={isLoading || !email || !password}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Signing in...
                          </>
                        ) : (
                          <>
                            <Zap className="w-4 h-4 mr-2" />
                            Sign In
                          </>
                        )}
                      </Button>
                      
                      {/* Inline feedback message */}
                      {feedback && (
                        <InlineMessage 
                          variant={feedback.type} 
                          message={feedback.message}
                          onDismiss={() => setFeedback(null)}
                        />
                      )}
                      
                      <Button 
                        type="button" 
                        variant="link" 
                        className="w-full text-sm text-muted-foreground hover:text-primary" 
                        onClick={() => setShowRecovery(true)}
                      >
                        Forgot your password?
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>

            {/* Footer */}
            <p className="text-center text-xs text-muted-foreground">
              Protected by enterprise-grade security
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}