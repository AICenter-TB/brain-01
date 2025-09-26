import React, { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  LayoutDashboard, 
  Users, 
  Bot, 
  Settings,
  MessageSquare,
  LogOut
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import AdminDashboard from './Dashboard';
import AdminUsers from './Users';
import AdminAgents from './Agents';
import AdminRequests from './Requests';
import AdminSettings from './Settings';

export default function Admin() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <div className="flex">
        {/* Sidebar */}
        <div className="w-64 bg-card border-r">
          <div className="flex h-16 items-center border-b px-6">
            <h2 className="text-lg font-semibold">Admin Panel</h2>
          </div>
          
          <div className="p-4">
            <Tabs value={activeTab} onValueChange={setActiveTab} orientation="vertical">
              <TabsList className="flex flex-col h-auto w-full bg-transparent">
                <TabsTrigger 
                  value="dashboard" 
                  className="w-full justify-start gap-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </TabsTrigger>
                <TabsTrigger 
                  value="users"
                  className="w-full justify-start gap-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Users className="h-4 w-4" />
                  Users
                </TabsTrigger>
                <TabsTrigger 
                  value="agents"
                  className="w-full justify-start gap-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Bot className="h-4 w-4" />
                  Agents
                </TabsTrigger>
                <TabsTrigger 
                  value="requests"
                  className="w-full justify-start gap-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <MessageSquare className="h-4 w-4" />
                  Requests
                </TabsTrigger>
                <TabsTrigger 
                  value="settings"
                  className="w-full justify-start gap-3 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          
          <div className="absolute bottom-4 left-4 right-4">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => signOut()}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1">
          <div className="p-8">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsContent value="dashboard" className="mt-0">
                <AdminDashboard />
              </TabsContent>
              <TabsContent value="users" className="mt-0">
                <AdminUsers />
              </TabsContent>
              <TabsContent value="agents" className="mt-0">
                <AdminAgents />
              </TabsContent>
              <TabsContent value="requests" className="mt-0">
                <AdminRequests />
              </TabsContent>
              <TabsContent value="settings" className="mt-0">
                <AdminSettings />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}