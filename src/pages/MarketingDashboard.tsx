import { useState } from "react";
import { ArrowLeft, FileText, Users, Clock, BarChart2, Settings, Bell, Filter, Search, FileIcon, Send, Mic } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useMarketingDashboard } from "@/hooks/useMarketingDashboard";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const MarketingDashboard = () => {
  const navigate = useNavigate();
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState("");

  const {
    notifications,
    documents,
    stats,
    plans,
    isLoading,
    markAllNotificationsAsRead
  } = useMarketingDashboard();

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

  const handleStartAgent = (agentType: string) => {
    setSelectedAgent(agentType);
    setChatOpen(true);
  };

  const handleSendMessage = () => {
    if (!chatMessage.trim()) return;
    // TODO: Integrate with AI agent
    setChatMessage("");
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
          <Badge className="bg-primary/10 text-primary hover:bg-primary/20">
            Marketing Dashboard
          </Badge>
        </div>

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
            <div className="grid md:grid-cols-2 gap-4">
              {/* AI Planning Agent */}
              <Card className="bg-card border-border/50">
                <CardContent className="p-6">
                  <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4">
                    <Settings className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">AI Planning Agent</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Create comprehensive marketing strategist and campaign plans with AI-powered insights and recommendations
                  </p>
                  <Button 
                    className="w-full bg-primary hover:bg-primary/90"
                    onClick={() => handleStartAgent("planning")}
                  >
                    Start AI
                  </Button>
                </CardContent>
              </Card>

              {/* AI Content Development Agent */}
              <Card className="bg-card border-border/50">
                <CardContent className="p-6">
                  <div className="p-3 rounded-lg bg-primary/10 w-fit mb-4">
                    <Settings className="w-6 h-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">AI Content Development Agent</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Generate high-quality marketing content, social media posts, and creative assets in seconds
                  </p>
                  <Button 
                    className="w-full bg-primary hover:bg-primary/90"
                    onClick={() => handleStartAgent("content")}
                  >
                    Start AI
                  </Button>
                </CardContent>
              </Card>
            </div>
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
                {recentFiles.map((file) => (
                  <div 
                    key={file.id}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-accent/50 cursor-pointer transition-colors"
                  >
                    <div className="p-2 rounded-lg bg-primary/10">
                      <FileIcon className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-foreground text-sm">{file.name}</p>
                      <p className="text-xs text-muted-foreground">{file.category} · {file.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Agent Chat Dialog */}
      <Dialog open={chatOpen} onOpenChange={setChatOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Settings className="w-5 h-5 text-primary" />
              </div>
              <div>
                <DialogTitle>
                  {selectedAgent === "planning" ? "AI Planning Agent" : "AI Content Development Agent"}
                </DialogTitle>
                <p className="text-sm text-muted-foreground">
                  {selectedAgent === "planning" 
                    ? "Expert in conducting Planning Agent" 
                    : "Expert in content creation and development"}
                </p>
              </div>
            </div>
          </DialogHeader>
          
          <div className="flex flex-col h-[400px]">
            {/* Chat Area */}
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border rounded-lg bg-muted/20">
              <div className="p-4 rounded-full bg-muted/50 mb-4">
                <Bell className="w-8 h-8 text-muted-foreground" />
              </div>
              <p className="font-medium text-muted-foreground mb-1">
                Start a conversation with {selectedAgent === "planning" ? "Planning Agent" : "Content Agent"}
              </p>
              <p className="text-sm text-muted-foreground">
                The agent has access to the project's vectorized data and the documents you select.
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 mt-4">
              <Button variant="outline" size="sm">
                <FileText className="w-4 h-4 mr-2" />
                Generate document
              </Button>
            </div>

            {/* Input */}
            <div className="flex items-center gap-2 mt-4">
              <Input 
                placeholder="Type your message or use microphone..." 
                className="flex-1"
              />
              <Button size="icon" variant="outline">
                🎤
              </Button>
              <Button size="icon" className="bg-primary hover:bg-primary/90">
                ➤
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MarketingDashboard;
