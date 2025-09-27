import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Brain, Settings, Layers, Target, Moon, Sun, LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { AgentsManagement } from "@/components/ai-center/AgentsManagement";
import { StageCategoriesManagement } from "@/components/ai-center/StageCategoriesManagement";
import { StagesManagement } from "@/components/ai-center/StagesManagement";

export default function AICenter() {
  const { theme, setTheme } = useTheme();
  const { user, signOut } = useAuth();

  const handleSignOut = () => {
    signOut();
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-6">
        {/* Header with theme toggle */}
        <div className="mb-8 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">AI Center</h1>
            <p className="text-muted-foreground">
              Manage AI agents, stage categories and system stages
            </p>
          </div>
          <div className="flex items-center gap-2">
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
              <span className="sr-only">Toggle theme</span>
            </Button>
            
            {/* Logout Icon - visible when user is authenticated */}
            {user && (
              <Button 
                variant="ghost" 
                size="sm" 
                className="h-9 w-9"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                <span className="sr-only">Logout</span>
              </Button>
            )}
          </div>
        </div>

        <Tabs defaultValue="agents" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="agents" className="flex items-center gap-2">
              <Brain className="w-4 h-4" />
              Agents
            </TabsTrigger>
            <TabsTrigger value="stage-categories" className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Stage Categories
            </TabsTrigger>
            <TabsTrigger value="stages" className="flex items-center gap-2">
              <Target className="w-4 h-4" />
              Stages
            </TabsTrigger>
          </TabsList>

          <TabsContent value="agents">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="w-5 h-5" />
                  Agents Management
                </CardTitle>
                <CardDescription>
                  Create, edit and manage AI agents in the system
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AgentsManagement />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stage-categories">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Layers className="w-5 h-5" />
                  Stage Categories
                </CardTitle>
                <CardDescription>
                  Organize stages into categories for better structure
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StageCategoriesManagement />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="stages">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Target className="w-5 h-5" />
                  Stages Management
                </CardTitle>
                <CardDescription>
                  Configure process stages and their requirements
                </CardDescription>
              </CardHeader>
              <CardContent>
                <StagesManagement />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}