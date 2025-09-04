import React, { useState, useEffect, useRef } from "react";
import { Plus, MessageCircle, FileText, Share2, Mail, Settings, Eye, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import Header from "@/components/Header";
import PlanningBriefingForm from "@/components/project-setup/PlanningBriefingForm";

interface MarketingSession {
  id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
}

interface MarketingContent {
  id: string;
  type: string;
  platform?: string;
  title: string;
  status: string;
  created_at: string;
  content: any;
}

export default function Marketing() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<MarketingSession[]>([]);
  const [activeSession, setActiveSession] = useState<MarketingSession | null>(null);
  const [contents, setContents] = useState<MarketingContent[]>([]);
  const [isCreateSessionOpen, setIsCreateSessionOpen] = useState(false);
  const [newSession, setNewSession] = useState({ title: "", description: "" });
  const [chatMessage, setChatMessage] = useState("");
  const [chatHistory, setChatHistory] = useState<any[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showBriefingForm, setShowBriefingForm] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [selectedContent, setSelectedContent] = useState<MarketingContent | null>(null);
  const [showContentModal, setShowContentModal] = useState(false);
  const [latestPlanning, setLatestPlanning] = useState<any>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      loadSessions();
    }
  }, [user]);

  useEffect(() => {
    if (activeSession) {
      loadContents();
      loadChatHistory();
    }
  }, [activeSession]);

  useEffect(() => {
    scrollToBottom();
  }, [chatHistory, isThinking]);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadSessions = async () => {
    try {
      const { data, error } = await supabase
        .from('marketing_sessions')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setSessions(data || []);
    } catch (error) {
      console.error('Error loading sessions:', error);
      toast.error('Erro ao carregar sessões');
    }
  };

  const loadContents = async () => {
    if (!activeSession) return;

    try {
      const { data, error } = await supabase
        .from('marketing_contents')
        .select('*')
        .eq('session_id', activeSession.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setContents(data || []);
      
      // Find latest planning
      const planning = data?.find(content => content.type === 'planning');
      setLatestPlanning(planning);
    } catch (error) {
      console.error('Error loading contents:', error);
    }
  };

  const loadChatHistory = async () => {
    if (!activeSession) return;

    try {
      const { data, error } = await supabase
        .from('agent_interactions')
        .select('*')
        .eq('session_id', activeSession.id)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setChatHistory(data || []);
    } catch (error) {
      console.error('Error loading chat history:', error);
    }
  };

  const createSession = async () => {
    if (!newSession.title.trim()) {
      toast.error('Título é obrigatório');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('marketing_sessions')
        .insert({
          user_id: user?.id,
          title: newSession.title,
          description: newSession.description,
          status: 'active'
        })
        .select()
        .single();

      if (error) throw error;
      
      setSessions([data, ...sessions]);
      setActiveSession(data);
      setNewSession({ title: "", description: "" });
      setIsCreateSessionOpen(false);
      toast.success('Sessão criada com sucesso!');
    } catch (error) {
      console.error('Error creating session:', error);
      toast.error('Erro ao criar sessão');
    }
  };

  const sendMessageToSupervisor = async () => {
    if (!chatMessage.trim() || !activeSession) return;

    const userMessage = chatMessage;
    setChatMessage("");
    setIsThinking(true);

    // Add user message immediately
    const newUserMessage = {
      agent_type: 'user',
      message: { content: userMessage },
      created_at: new Date().toISOString()
    };
    setChatHistory(prev => [...prev, newUserMessage]);

    try {
      // Include planning context if available
      const messageBody: any = {
        message: userMessage,
        sessionId: activeSession.id
      };

      if (latestPlanning) {
        messageBody.planningContext = latestPlanning.content;
      }

      const { data, error } = await supabase.functions.invoke('marketing-supervisor', {
        body: messageBody
      });

      if (error) throw error;

      // Add supervisor response
      const supervisorMessage = {
        agent_type: 'supervisor',
        message: { content: data.response },
        created_at: new Date().toISOString()
      };
      
      setChatHistory(prev => [...prev, supervisorMessage]);
      toast.success('Mensagem enviada ao supervisor');
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Erro ao enviar mensagem');
    } finally {
      setIsThinking(false);
    }
  };

  const generatePlanningFromBriefing = async (briefingData: any) => {
    if (!activeSession) return;

    setIsGenerating(true);
    toast.info('Gerando planning estratégico...', { duration: 3000 });
    
    try {
      const briefingText = `
BRIEFING COMPLETO PARA PLANNING DE MARKETING

PERÍODO: ${briefingData.periodo.inicio} a ${briefingData.periodo.fim}

OBJETIVOS:
${briefingData.objetivos.map((obj: string) => `- ${obj}`).join('\n')}

PERSONAS:
${briefingData.personas.map((persona: string) => `- ${persona}`).join('\n')}

CANAIS E CADÊNCIA:
${briefingData.canais.map((canal: any) => `- ${canal.nome}: ${canal.frequencia} (Objetivo: ${canal.objetivo})`).join('\n')}

PILARES DE CONTEÚDO:
${briefingData.pilares.map((pilar: string) => `- ${pilar}`).join('\n')}

TEMAS ESPECÍFICOS:
${briefingData.temas.map((tema: string) => `- ${tema}`).join('\n')}

TOM DE VOZ: ${briefingData.tomDeVoz}

CTAS PRINCIPAIS:
${briefingData.ctas.map((cta: string) => `- ${cta}`).join('\n')}

MÉTRICAS DE SUCESSO:
${briefingData.metricas.map((metrica: string) => `- ${metrica}`).join('\n')}

APROVADOR: ${briefingData.aprovador.nome} (${briefingData.aprovador.email})

RESTRIÇÕES: ${briefingData.restricoes}

OBSERVAÇÕES: ${briefingData.observacoes}
      `;

      console.log('Calling planning agent with:', {
        prompt: briefingText,
        sessionId: activeSession.id
      });

      const { data, error } = await supabase.functions.invoke('planning-agent', {
        body: {
          prompt: briefingText,
          sessionId: activeSession.id
        }
      });

      console.log('Planning agent response:', { data, error });

      if (error) {
        console.error('Planning agent error:', error);
        toast.error(`Erro na Planning Agent: ${error.message}`);
        return;
      }

      if (!data || !data.planning) {
        console.error('Invalid planning response:', data);
        toast.error('Resposta inválida da Planning Agent');
        return;
      }

      console.log('Planning generated successfully:', data);
      
      // Adicionar planning ao chat history
      const planningMessage = {
        agent_type: 'planning',
        message: { 
          content: data.planning,
          planning_id: data.planningId 
        },
        created_at: new Date().toISOString()
      };
      
      setChatHistory(prev => [...prev, planningMessage]);
      
      toast.success('Planning estratégico gerado com sucesso!');
      setShowBriefingForm(false);
      
      // Recarregar dados
      await Promise.all([loadContents(), loadChatHistory()]);
    } catch (error: any) {
      console.error('Error generating planning:', error);
      toast.error(`Erro ao gerar planning: ${error.message || 'Erro desconhecido'}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const generateSocialMedia = async (platform: string, planningId: string) => {
    setIsGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('social-media-agent', {
        body: {
          planningId,
          platform,
          sessionId: activeSession?.id
        }
      });

      if (error) throw error;

      toast.success(`Conteúdo para ${platform} gerado com sucesso!`);
      loadContents();
      loadChatHistory();
    } catch (error) {
      console.error('Error generating social media content:', error);
      toast.error('Erro ao gerar conteúdo');
    } finally {
      setIsGenerating(false);
    }
  };

  const generateNewsletter = async (planningId: string, type: string = 'informativa') => {
    setIsGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('newsletter-agent', {
        body: {
          planningId,
          newsletterType: type,
          sessionId: activeSession?.id
        }
      });

      if (error) throw error;

      toast.success('Newsletter gerada com sucesso!');
      loadContents();
      loadChatHistory();
    } catch (error) {
      console.error('Error generating newsletter:', error);
      toast.error('Erro ao gerar newsletter');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleContentView = (content: MarketingContent) => {
    setSelectedContent(content);
    setShowContentModal(true);
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit'
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Sidebar - Sessions */}
          <div className="lg:w-1/3 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold">Sessões de Marketing</h2>
              <Dialog open={isCreateSessionOpen} onOpenChange={setIsCreateSessionOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Nova Sessão
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Criar Nova Sessão</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <Input
                      placeholder="Título da sessão"
                      value={newSession.title}
                      onChange={(e) => setNewSession({ ...newSession, title: e.target.value })}
                    />
                    <Textarea
                      placeholder="Descrição (opcional)"
                      value={newSession.description}
                      onChange={(e) => setNewSession({ ...newSession, description: e.target.value })}
                    />
                    <Button onClick={createSession} className="w-full">
                      Criar Sessão
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>

            <div className="space-y-2">
              {sessions.map((session) => (
                <Card
                  key={session.id}
                  className={`cursor-pointer transition-colors ${
                    activeSession?.id === session.id ? 'border-primary bg-primary/5' : ''
                  }`}
                  onClick={() => setActiveSession(session)}
                >
                  <CardContent className="p-4">
                    <h3 className="font-semibold truncate">{session.title}</h3>
                    <p className="text-sm text-muted-foreground truncate">{session.description}</p>
                    <Badge variant="secondary" className="mt-2">
                      {session.status}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Main Content */}
          <div className="lg:w-2/3 space-y-6">
            {activeSession ? (
              <>
                {/* Session Header */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5" />
                      {activeSession.title}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-muted-foreground">{activeSession.description}</p>
                  </CardContent>
                </Card>

                {/* Action Buttons */}
                <div className="flex gap-2 flex-wrap">
                   <Button onClick={() => setShowBriefingForm(true)} disabled={isGenerating}>
                     {isGenerating ? (
                       <>
                         <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary mr-2"></div>
                         Gerando...
                       </>
                     ) : (
                       <>
                         <FileText className="h-4 w-4 mr-2" />
                         Criar Planning Completo
                       </>
                     )}
                   </Button>
                  <Button variant="outline" disabled={isGenerating || contents.filter(c => c.type === 'planning').length === 0}>
                    <Share2 className="h-4 w-4 mr-2" />
                    Social Media
                  </Button>
                  <Button variant="outline" disabled={isGenerating || contents.filter(c => c.type === 'planning').length === 0}>
                    <Mail className="h-4 w-4 mr-2" />
                    Newsletter
                  </Button>
                </div>

                {/* Briefing Form Dialog */}
                {showBriefingForm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-background rounded-lg max-h-[90vh] overflow-y-auto">
                      <PlanningBriefingForm
                        onSubmit={generatePlanningFromBriefing}
                        onCancel={() => setShowBriefingForm(false)}
                        isLoading={isGenerating}
                      />
                    </div>
                  </div>
                )}

                {/* Chat Interface */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5" />
                      Chat com Supervisor
                      {latestPlanning && (
                        <Badge variant="outline" className="text-xs">
                          <FileText className="h-3 w-3 mr-1" />
                          Planning Ativo
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                     <div className="h-96 overflow-y-auto border rounded-lg p-4 space-y-3">
                       {chatHistory.map((interaction, index) => (
                         <div
                           key={index}
                           className={`p-3 rounded-lg transition-all duration-200 ${
                             interaction.agent_type === 'user'
                               ? 'bg-primary text-primary-foreground ml-12 animate-fade-in'
                               : interaction.agent_type === 'planning'
                               ? 'bg-blue-50 border border-blue-200 mr-12 animate-fade-in'
                               : 'bg-muted mr-12 animate-fade-in'
                           }`}
                         >
                           <div className="flex items-center gap-2 text-sm font-semibold mb-2">
                             {interaction.agent_type === 'user' 
                               ? '👤 Você' 
                               : interaction.agent_type === 'planning'
                               ? '🎯 Planning Agent'
                               : '🤖 Supervisor'}
                             <span className="text-xs opacity-70">
                               {formatTimestamp(interaction.created_at)}
                             </span>
                           </div>
                           <div className="text-sm whitespace-pre-wrap">
                             {interaction.message?.content || 
                              interaction.message?.user_message || 
                              interaction.message?.supervisor_response}
                           </div>
                           {interaction.agent_type === 'planning' && (
                             <div className="mt-3 pt-2 border-t border-blue-200">
                               <Badge variant="secondary" className="text-xs">
                                 Planning Estratégico Gerado
                               </Badge>
                             </div>
                           )}
                         </div>
                       ))}
                       
                       {isThinking && (
                         <div className="bg-muted mr-12 p-3 rounded-lg animate-fade-in">
                           <div className="flex items-center gap-2 text-sm font-semibold mb-2">
                             🤖 Supervisor
                             <Clock className="h-3 w-3" />
                           </div>
                           <div className="flex items-center gap-2 text-sm text-muted-foreground">
                             <div className="flex space-x-1">
                               <div className="w-2 h-2 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                               <div className="w-2 h-2 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                               <div className="w-2 h-2 bg-primary rounded-full animate-bounce"></div>
                             </div>
                             Agente está pensando...
                           </div>
                         </div>
                       )}
                       
                       {chatHistory.length === 0 && !isThinking && (
                         <div className="text-center text-muted-foreground py-12">
                           <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                           <h4 className="font-semibold mb-2">Bem-vindo ao Chat Inteligente!</h4>
                           <p className="text-sm">
                             {latestPlanning 
                               ? "Seu planning está carregado como contexto. Faça perguntas sobre estratégia, conteúdo ou solicite ajustes."
                               : "Comece gerando um planning ou enviando uma mensagem para interagir com o supervisor."
                             }
                           </p>
                         </div>
                       )}
                       <div ref={chatEndRef} />
                     </div>
                    <div className="flex gap-2">
                      <Input
                        placeholder={latestPlanning ? "Pergunte sobre o planning ou solicite ajustes..." : "Digite sua mensagem..."}
                        value={chatMessage}
                        onChange={(e) => setChatMessage(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessageToSupervisor()}
                        disabled={isThinking}
                        className="flex-1"
                      />
                      <Button onClick={sendMessageToSupervisor} disabled={isThinking || !chatMessage.trim()}>
                        {isThinking ? 'Enviando...' : 'Enviar'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Generated Contents */}
                <Card>
                  <CardHeader>
                    <CardTitle>Conteúdos Gerados</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {contents.length > 0 ? (
                      <div className="grid gap-4">
                        {contents.map((content) => (
                          <div key={content.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                            <div className="flex items-center justify-between">
                              <h4 className="font-semibold">{content.title}</h4>
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleContentView(content)}
                                  className="h-8"
                                >
                                  <Eye className="h-3 w-3 mr-1" />
                                  Ver Detalhes
                                </Button>
                                <Badge variant={content.type === 'planning' ? 'default' : 'secondary'}>
                                  {content.type}
                                </Badge>
                                {content.platform && (
                                  <Badge variant="outline">{content.platform}</Badge>
                                )}
                                <Badge variant={content.status === 'draft' ? 'secondary' : 'default'}>
                                  {content.status}
                                </Badge>
                              </div>
                            </div>
                            <p className="text-sm text-muted-foreground mt-2">
                              {new Date(content.created_at).toLocaleString('pt-BR')}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>Nenhum conteúdo gerado ainda.</p>
                        <p className="text-sm">Crie um planning para começar.</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Content Details Modal */}
                <Dialog open={showContentModal} onOpenChange={setShowContentModal}>
                  <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2">
                        <FileText className="h-5 w-5" />
                        {selectedContent?.title}
                        <Badge variant={selectedContent?.type === 'planning' ? 'default' : 'secondary'}>
                          {selectedContent?.type}
                        </Badge>
                        {selectedContent?.platform && (
                          <Badge variant="outline">{selectedContent.platform}</Badge>
                        )}
                      </DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="text-sm text-muted-foreground">
                        Criado em: {selectedContent && new Date(selectedContent.created_at).toLocaleString('pt-BR')}
                      </div>
                      {selectedContent?.content && (
                        <div className="bg-muted p-4 rounded-lg">
                          <h4 className="font-semibold mb-2">Conteúdo:</h4>
                          <pre className="whitespace-pre-wrap text-sm overflow-x-auto">
                            {typeof selectedContent.content === 'string' 
                              ? selectedContent.content 
                              : JSON.stringify(selectedContent.content, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              </>
            ) : (
              <Card>
                <CardContent className="text-center py-12">
                  <MessageCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">Selecione uma Sessão</h3>
                  <p className="text-muted-foreground">
                    Escolha uma sessão existente ou crie uma nova para começar a trabalhar com os agentes de marketing.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}