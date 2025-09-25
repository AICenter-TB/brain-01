import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Eye, Calendar, FileText } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

interface AgentResponse {
  id: string;
  response_content: string;
  status: string;
  created_at: string;
  metadata: any;
}

interface AgentResultsDialogProps {
  agentId: string;
  agentName: string;
  projectId: string;
}

export function AgentResultsDialog({ agentId, agentName, projectId }: AgentResultsDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<AgentResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadResults();
    }
  }, [isOpen, agentId, projectId]);

  const loadResults = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('agent_responses')
        .select('*')
        .eq('agent_id', agentId)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setResults(data || []);
    } catch (error) {
      console.error('Erro ao carregar resultados:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Eye className="h-4 w-4 mr-2" />
          Ver Resultados
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <FileText className="h-5 w-5" />
            Resultados de {agentName}
          </DialogTitle>
        </DialogHeader>

        <ScrollArea className="flex-1">
          <div className="space-y-4 p-4">
            {isLoading ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Carregando resultados...</p>
              </div>
            ) : results.length > 0 ? (
              results.map((result) => (
                <Card key={result.id} className="border-l-4 border-l-primary">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <CardTitle className="text-base">
                        Resultado Gerado
                      </CardTitle>
                      <div className="flex items-center gap-2">
                        <Badge variant={result.status === 'generated' ? 'default' : 'secondary'}>
                          {result.status}
                        </Badge>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {formatDistanceToNow(new Date(result.created_at), { 
                            addSuffix: true, 
                            locale: ptBR 
                          })}
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm max-w-none">
                      <div className="whitespace-pre-wrap text-sm">
                        {result.response_content}
                      </div>
                    </div>
                    
                    {result.metadata?.user_message && (
                      <div className="mt-4 p-3 bg-muted rounded-lg">
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Mensagem do usuário:
                        </p>
                        <p className="text-sm">
                          {result.metadata.user_message}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            ) : (
              <div className="text-center py-8">
                <FileText className="h-12 w-12 mx-auto mb-4 opacity-50 text-muted-foreground" />
                <p className="text-muted-foreground">
                  Nenhum resultado gerado ainda por este agente.
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Use o chat para interagir com o agente e gerar novos resultados.
                </p>
              </div>
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}