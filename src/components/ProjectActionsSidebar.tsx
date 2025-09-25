import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Play, ExternalLink, CheckCircle, Clock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface ProjectAction {
  id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  required_info: string[];
  estimated_duration: string;
  external_research_type: string;
  agent_id: string;
}

interface ProjectActionsSidebarProps {
  projectId: string;
  actions: ProjectAction[];
  onActionStart: (actionId: string) => void;
  updateActionStatus: (actionId: string, status: string) => void;
}

const priorityColors = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  low: "bg-blue-50 text-blue-700 border-blue-200"
};

const statusColors = {
  pending: "text-gray-600",
  running: "text-blue-600",
  completed: "text-green-600"
};

export function ProjectActionsSidebar({ projectId, actions, onActionStart, updateActionStatus }: ProjectActionsSidebarProps) {
  const [startingActions, setStartingActions] = useState<Set<string>>(new Set());
  const { toast } = useToast();

  const handleStartAgent = async (actionId: string) => {
    setStartingActions(prev => new Set(prev).add(actionId));
    
    try {
      console.log('Starting agent for action:', actionId);
      
      // Update status to running
      updateActionStatus(actionId, 'running');
      
      // Call edge function to generate agent response
      const { data, error } = await supabase.functions.invoke('generate-agent-response', {
        body: { project_action_id: actionId }
      });

      if (error) {
        console.error('Edge function error:', error);
        // Reset status to pending on error
        updateActionStatus(actionId, 'pending');
        throw error;
      }

      console.log('Agent response generated:', data);
      
      // Update status to completed
      updateActionStatus(actionId, 'completed');

      toast({
        title: "Agent Completed",
        description: "The agent has completed the analysis and generated a response."
      });

      onActionStart(actionId);
    } catch (error) {
      console.error('Error starting agent:', error);
      toast({
        title: "Error",
        description: "Failed to start the agent. Please try again.",
        variant: "destructive"
      });
    } finally {
      setStartingActions(prev => {
        const newSet = new Set(prev);
        newSet.delete(actionId);
        return newSet;
      });
    }
  };

  return (
    <div className="w-80 bg-background border-l border-border h-full overflow-y-auto">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <div className="w-6 h-6 bg-primary/10 rounded flex items-center justify-center">
            <Play className="h-3 w-3 text-primary" />
          </div>
          <h2 className="text-lg font-semibold">Next Actions</h2>
        </div>

        <div className="space-y-4">
          {actions.map((action) => (
            <Card key={action.id} className="border border-border">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-sm font-medium leading-tight">
                    {action.title}
                  </CardTitle>
                  <Badge 
                    variant="outline" 
                    className={`text-xs shrink-0 ${priorityColors[action.priority as keyof typeof priorityColors]}`}
                  >
                    {action.priority.charAt(0).toUpperCase() + action.priority.slice(1)}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {action.description}
                </p>
              </CardHeader>

              <CardContent className="pt-0 space-y-3">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">
                    {action.external_research_type}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {action.estimated_duration}
                  </span>
                </div>

                {action.required_info && action.required_info.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-foreground mb-1">
                      Required information:
                    </p>
                    <div className="space-y-1">
                      {action.required_info.map((info, index) => (
                        <div key={index} className="flex items-center gap-2 text-xs text-muted-foreground">
                          <div className="w-1 h-1 bg-muted-foreground rounded-full" />
                          {info}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2">
                  {action.status === 'completed' ? (
                    <div className="flex items-center gap-2 text-xs text-green-600">
                      <CheckCircle className="h-3 w-3" />
                      Completed
                    </div>
                  ) : action.status === 'running' ? (
                    <div className="flex items-center gap-2 text-xs text-blue-600">
                      <Clock className="h-3 w-3" />
                      Running
                    </div>
                  ) : (
                    <Button 
                      size="sm" 
                      className="w-full text-xs h-8 bg-red-500 hover:bg-red-600 text-white"
                      onClick={() => handleStartAgent(action.id)}
                      disabled={startingActions.has(action.id)}
                    >
                      <Play className="h-3 w-3 mr-1" />
                      {startingActions.has(action.id) ? 'Starting...' : 'Start Agent'}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {actions.length === 0 && (
            <div className="text-center py-8">
              <p className="text-sm text-muted-foreground">
                No actions available for this project yet.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}