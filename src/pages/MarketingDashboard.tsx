import { useState } from "react";
import { FileText, Users, Clock, BarChart2, Bell, Filter, Search, FileIcon, Target, Loader2, LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useMarketingDashboard } from "@/hooks/useMarketingDashboard";
import { useQuery } from "@tanstack/react-query";
import { entityApi } from "@/lib/secureClient";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { MarketingAgentChat } from "@/components/marketing/MarketingAgentChat";
import { icons } from "lucide-react";

interface Agent {
  id: string;
  name: string;
  description: string | null;
  category: string;
  status: string;
  capabilities: string[];
  color: string | null;
  icon: string | null;
  prompt: string | null;
}

// Helper to get Lucide icon dynamically
const getIconComponent = (iconName: string | null): LucideIcon => {
  if (!iconName) return Target;
  
  // Convert kebab-case or snake_case to PascalCase
  const pascalCase = iconName
    .split(/[-_]/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('');
  
  const IconComponent = icons[pascalCase as keyof typeof icons];
  return IconComponent || Target;
};

const MarketingDashboard = () => {
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const {
    notifications,
    documents,
    stats,
    plans,
    isLoading,
    markAllNotificationsAsRead
  } = useMarketingDashboard();

  // Fetch marketing agents from database
  const { data: marketingAgents = [], isLoading: isLoadingAgents } = useQuery({
    queryKey: ['marketing-agents'],
    queryFn: async () => {
      const { data, error } = await entityApi.agents.list({ 
        category: 'marketing', 
        status: 'active' 
      });
      if (error) throw new Error(error.message);
      return (data || []) as Agent[];
    }
  });

  const statsDisplay = [
    { label: "Marketing Plans Created", value: stats.plansCreated.toString(), icon: FileText },
    { label: "Contents Generated", value: stats.contentsGenerated > 1000 ? `${(stats.contentsGenerated / 1000).toFixed(1)}k` : stats.contentsGenerated.toString(), icon: BarChart2 },
    { label: "Active Users", value: stats.activeUsers.toString(), icon: Users },
    { label: "Hours Operated With AI", value: stats.hoursOperated, icon: Clock },
  ];

  const documentCategories = [
    { id: "1", name: "Plans", count: plans.filter(p => p.type === 'plan').length || 0, icon: "📋" },
    { id: "2", name: "Contents", count: plans.filter(p => p.type === 'content').length || 0, icon: "📝" },
    { id: "3", name: "Reports", count: documents.filter(d => d.category === 'report').length || 0, icon: "📊" },
    { id: "4", name: "Campaigns", count: documents.filter(d => d.category === 'campaign').length || 0, icon: "📣" },
  ];

  const recentFiles = plans.slice(0, 6).map(plan => ({
    id: plan.id,
    name: plan.title,
    category: plan.type,
    time: format(new Date(plan.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })
  }));

  const handleStartAgent = (agent: Agent) => {
    setSelectedAgent(agent);
    setChatOpen(true);
  };

  const handleCloseChat = () => {
    setChatOpen(false);
    setSelectedAgent(null);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        <PageBreadcrumb items={[{ label: "Marketing Dashboard" }]} />
        
        {/* Title */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground">Marketing Dashboard</h1>
          <p className="text-muted-foreground mt-1">Welcome back! Here's what's happening with your AI agents today</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {statsDisplay.map((stat, index) => (
            <Card key={index} className="bg-card border-border/50">
              <CardContent className="p-4">
                <div className="p-2 rounded-lg bg-primary/10 w-fit mb-3">
                  <stat.icon className="w-5 h-5 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
                <p className="text-2xl font-bold text-foreground">{stat.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* AI Agents + Notifications */}
        <div className="grid lg:grid-cols-3 gap-6 mb-8">
          {/* AI Agents Section */}
          <div className="lg:col-span-2">
            <h2 className="text-xl font-semibold text-foreground mb-4">AI Agents</h2>
            
            {isLoadingAgents ? (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="w-6 h-6 animate-spin mr-2 text-primary" />
                <span className="text-muted-foreground">Loading agents...</span>
              </div>
            ) : marketingAgents.length === 0 ? (
              <Card className="bg-card border-border/50">
                <CardContent className="p-8 text-center">
                  <Target className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">No marketing agents configured.</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Ask an administrator to create marketing agents in the AI Center.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {marketingAgents.map((agent) => {
                  const IconComponent = getIconComponent(agent.icon);
                  
                  return (
                    <Card 
                      key={agent.id} 
                      className="bg-card border-border/50 hover:shadow-lg transition-all duration-300 group overflow-hidden flex flex-col h-full"
                    >
                      <CardContent className="p-6 flex flex-col flex-1">
                        {/* Gradient accent bar using design system primary */}
                        <div 
                          className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary to-primary/60"
                        />
                        
                        {/* Icon with design system colors */}
                        <div 
                          className="p-3 rounded-xl w-fit mb-4 transition-transform group-hover:scale-110 bg-primary/10"
                        >
                          <IconComponent 
                            className="w-6 h-6 text-primary" 
                          />
                        </div>
                        
                        <h3 className="font-semibold text-foreground mb-2 line-clamp-1">{agent.name}</h3>
                        <p className="text-sm text-muted-foreground mb-4 line-clamp-2 min-h-[40px]">
                          {agent.description || 'AI-powered assistant ready to help with your marketing tasks.'}
                        </p>
                        
                        {/* Capabilities badges - fixed height area */}
                        <div className="flex flex-wrap gap-1.5 mb-4 min-h-[56px]">
                          {agent.capabilities && agent.capabilities.length > 0 ? (
                            <>
                              {agent.capabilities.slice(0, 3).map((cap, idx) => (
                                <Badge 
                                  key={idx} 
                                  variant="secondary" 
                                  className="text-xs font-normal bg-secondary text-secondary-foreground"
                                >
                                  {cap}
                                </Badge>
                              ))}
                              {agent.capabilities.length > 3 && (
                                <Badge variant="outline" className="text-xs">
                                  +{agent.capabilities.length - 3}
                                </Badge>
                              )}
                            </>
                          ) : (
                            <Badge variant="secondary" className="text-xs font-normal">
                              AI Assistant
                            </Badge>
                          )}
                        </div>
                        
                        {/* Button pushed to bottom */}
                        <div className="mt-auto">
                          <Button 
                            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
                            onClick={() => handleStartAgent(agent)}
                          >
                            Start AI
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notifications */}
          <Card className="bg-card border-border/50">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <Bell className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Notifications ({notifications.filter(n => !n.read_at).length})</CardTitle>
                    <p className="text-xs text-muted-foreground">Stay updated with your team</p>
                  </div>
                </div>
                <Button 
                  variant="link" 
                  size="sm" 
                  className="text-primary p-0 h-auto"
                  onClick={markAllNotificationsAsRead}
                  disabled={notifications.filter(n => !n.read_at).length === 0}
                >
                  Mark all read
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-2">
              <ScrollArea className="h-[280px]">
                <div className="space-y-3">
                  {notifications.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground text-sm">
                      Nenhuma notificação
                    </div>
                  ) : (
                    notifications.map((notification) => (
                      <div 
                        key={notification.id}
                        className={`p-3 rounded-lg border ${notification.read_at ? 'bg-muted/30 border-border/50' : 'bg-primary/5 border-primary/10'}`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="p-2 rounded-lg bg-primary/10 mt-0.5">
                            <Bell className="w-3 h-3 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-medium text-sm text-foreground">{notification.title}</p>
                              <span className="text-xs text-muted-foreground whitespace-nowrap">
                                {format(new Date(notification.created_at), "dd/MM HH:mm", { locale: ptBR })}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{notification.description}</p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* Document Repository */}
        <Card className="bg-card border-border/50 mb-8">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-xl">Document Repository</CardTitle>
              <Button variant="outline" size="sm">
                <Filter className="w-4 h-4 mr-2" />
                Filter
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {/* Search */}
            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Search documents, folders, and files..." 
                className="pl-10"
              />
            </div>

            {/* Categories */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {documentCategories.map((category) => (
                <Card 
                  key={category.id}
                  className="bg-card hover:bg-accent/50 cursor-pointer transition-colors border-border/50"
                >
                  <CardContent className="p-4 flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <FileText className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{category.name}</p>
                      <p className="text-sm text-muted-foreground">{category.count} items</p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Recent Files */}
            <div>
              <h3 className="font-semibold text-foreground mb-4">Recent Files</h3>
              <div className="space-y-2">
                {recentFiles.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No recent files</p>
                ) : (
                  recentFiles.map((file) => (
                    <div 
                      key={file.id}
                      className="flex items-center gap-3 p-3 rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                    >
                      <div className="p-2 rounded-lg bg-primary/10">
                        <FileIcon className="w-4 h-4 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground text-sm truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{file.category} · {file.time}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Agent Chat Dialog */}
      {selectedAgent && (
        <MarketingAgentChat 
          agent={selectedAgent}
          isOpen={chatOpen}
          onClose={handleCloseChat}
        />
      )}
    </div>
  );
};

export default MarketingDashboard;
