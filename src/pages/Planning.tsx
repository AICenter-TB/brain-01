import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/hooks/use-toast';
import { useMarketingPlans } from '@/hooks/useMarketingPlans';
import { ApprovedPlansSection } from '@/components/ApprovedPlansSection';
import PlanningBriefingForm from '@/components/project-setup/PlanningBriefingForm';
import { FormattedText } from '@/components/FormattedText';
import { type BriefingData, formatBriefingAsPrompt } from '@/lib/utils/briefingFormatter';
import { testBriefingData, testFormatter } from '@/lib/utils/testBriefing';
import { 
  MessageSquare, 
  Plus, 
  Send, 
  Clock, 
  FileText, 
  Calendar,
  Bot,
  User,
  CheckCircle,
  Eye,
  Loader2,
  TestTube2,
  ThumbsUp,
  Star
} from 'lucide-react';

// N8N Webhook URL
const N8N_WEBHOOK_URL = 'https://thebakery.app.n8n.cloud/webhook/053b596f-10c5-4b57-acc1-4f6e60e78d65';

// Local Storage Keys
const STORAGE_KEYS = {
  SESSIONS: 'n8n-marketing-sessions',
  ACTIVE_SESSION: 'n8n-active-session',
  CHAT_HISTORY: 'n8n-chat-history',
  CONTENTS: 'n8n-marketing-contents'
};

// Interfaces
interface MarketingSession {
  id: string;
  title: string;
  description: string;
  status: 'active' | 'completed';
  needs_briefing: boolean;
  briefing_completed: boolean;
  created_at: string;
}

interface ChatMessage {
  id: string;
  session_id: string;
  message: string;
  response: string;
  created_at: string;
}

interface MarketingContent {
  id: string;
  session_id: string;
  type: 'planning' | 'social_media' | 'newsletter';
  platform?: string;
  title: string;
  content: string;
  status: 'generated' | 'approved';
  created_at: string;
}

export default function Planning() {
  const { user } = useAuth();
  const { plans: approvedPlans, refetch: refetchPlans } = useMarketingPlans();
  
  // State management
  const [sessions, setSessions] = useState<MarketingSession[]>([]);
  const [activeSession, setActiveSession] = useState<MarketingSession | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [contents, setContents] = useState<MarketingContent[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  
  // Modal states
  const [showNewSessionDialog, setShowNewSessionDialog] = useState(false);
  const [showContentDialog, setShowContentDialog] = useState(false);
  const [selectedContent, setSelectedContent] = useState<MarketingContent | null>(null);
  const [newSessionTitle, setNewSessionTitle] = useState('');
  const [newSessionDescription, setNewSessionDescription] = useState('');

  // Load data from localStorage
  useEffect(() => {
    if (!user) return;
    
    const storedSessions = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    const storedActiveSession = localStorage.getItem(STORAGE_KEYS.ACTIVE_SESSION);
    const storedContents = localStorage.getItem(STORAGE_KEYS.CONTENTS);
    
    if (storedSessions) {
      setSessions(JSON.parse(storedSessions));
    }
    
    if (storedActiveSession) {
      const activeSessionData = JSON.parse(storedActiveSession);
      setActiveSession(activeSessionData);
      loadChatHistory(activeSessionData.id);
    }
    
    if (storedContents) {
      setContents(JSON.parse(storedContents));
    }
  }, [user]);

  // Monitor chatInput changes for debugging
  useEffect(() => {
    console.log('🔍 ChatInput mudou:', chatInput ? `"${chatInput.substring(0, 100)}..."` : 'vazio');
  }, [chatInput]);

  // Save data to localStorage
  const saveToStorage = (key: string, data: any) => {
    localStorage.setItem(key, JSON.stringify(data));
  };

  const loadChatHistory = (sessionId: string) => {
    const storedHistory = localStorage.getItem(`${STORAGE_KEYS.CHAT_HISTORY}-${sessionId}`);
    if (storedHistory) {
      setChatHistory(JSON.parse(storedHistory));
    } else {
      setChatHistory([]);
    }
  };

  const createSession = () => {
    if (!newSessionTitle.trim()) return;
    
    const newSession: MarketingSession = {
      id: Date.now().toString(),
      title: newSessionTitle,
      description: newSessionDescription,
      status: 'active',
      needs_briefing: true,
      briefing_completed: false,
      created_at: new Date().toISOString()
    };
    
    const updatedSessions = [newSession, ...sessions];
    setSessions(updatedSessions);
    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions);
    
    setActiveSession(newSession);
    saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, newSession);
    setShowBriefing(true);
    
    setNewSessionTitle('');
    setNewSessionDescription('');
    setShowNewSessionDialog(false);
    
    toast({
      title: "Sessão criada",
      description: "Preencha o briefing para começar!",
    });
  };

  const switchSession = (session: MarketingSession) => {
    setActiveSession(session);
    saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, session);
    loadChatHistory(session.id);
    setShowBriefing(session.needs_briefing && !session.briefing_completed);
  };

  // Send message to N8N webhook
  const sendToN8N = async (message: string, context?: any) => {
    if (!activeSession) return;
    
    setIsLoading(true);
    
    try {
      const payload = {
        session_id: activeSession.id,
        session_title: activeSession.title,
        user_id: user?.id,
        message: message,
        context: context,
        timestamp: new Date().toISOString(),
        chat_history: chatHistory.slice(-5) // Send last 5 messages for context
      };
      
      console.log('📤 Enviando para N8N:', payload);
      
      const response = await fetch(N8N_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      console.log('📥 Resposta do N8N:', result);
      
      // Extract response from N8N output with fallbacks
      const n8nResponse = result.output || result.response || result.message || JSON.stringify(result);
      
      // Save conversation to localStorage
      const newMessage: ChatMessage = {
        id: Date.now().toString(),
        session_id: activeSession.id,
        message: message,
        response: n8nResponse,
        created_at: new Date().toISOString()
      };
      
      const updatedHistory = [...chatHistory, newMessage];
      setChatHistory(updatedHistory);
      saveToStorage(`${STORAGE_KEYS.CHAT_HISTORY}-${activeSession.id}`, updatedHistory);
      
      // If N8N generated content, save it
      if (result.content) {
        const newContent: MarketingContent = {
          id: Date.now().toString(),
          session_id: activeSession.id,
          type: result.content_type || 'planning',
          title: result.content_title || 'Conteúdo Gerado',
          content: result.content,
          status: 'generated',
          created_at: new Date().toISOString()
        };
        
        const updatedContents = [newContent, ...contents];
        setContents(updatedContents);
        saveToStorage(STORAGE_KEYS.CONTENTS, updatedContents);
      }
      
      setChatInput('');
      
    } catch (error) {
      console.error('❌ Erro ao comunicar com N8N:', error);
      toast({
        title: "Erro na comunicação",
        description: "Falha ao comunicar com o N8N. Verifique a conexão.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = () => {
    if (!chatInput.trim() || !activeSession) return;
    sendToN8N(chatInput);
  };

  const handleBriefingSubmit = (briefingData: BriefingData) => {
    console.log('🚀 === INÍCIO DO BRIEFING SUBMIT ===');
    console.log('📝 Briefing recebido:', briefingData);
    
    // Verificar se todos os campos obrigatórios existem
    const requiredFields = ['periodo', 'objetivos', 'personas', 'canais', 'pilares', 'tomDeVoz', 'aprovador'];
    const missingFields = requiredFields.filter(field => !briefingData[field as keyof BriefingData]);
    
    if (missingFields.length > 0) {
      console.error('❌ Campos obrigatórios faltando:', missingFields);
      toast({
        title: "Erro no briefing",
        description: `Campos obrigatórios faltando: ${missingFields.join(', ')}`,
        variant: "destructive",
      });
      return;
    }
    
    console.log('✅ Todos os campos obrigatórios presentes');
    
    try {
      const briefingText = formatBriefingAsPrompt(briefingData);
      console.log('📝 Prompt formatado com sucesso (tamanho):', briefingText.length);
      console.log('📝 Preview do prompt:', briefingText.substring(0, 300) + '...');
      
      // Usar callback para garantir que o estado seja atualizado
      setChatInput(prevInput => {
        console.log('🔄 Estado anterior do chatInput:', prevInput ? prevInput.substring(0, 50) + '...' : 'vazio');
        console.log('🔄 Novo chatInput sendo definido:', briefingText.substring(0, 50) + '...');
        return briefingText;
      });
      
      setShowBriefing(false);
      console.log('✅ Briefing form fechado');
      
      // Mark briefing as completed
      if (activeSession) {
        const updatedSession = {
          ...activeSession,
          briefing_completed: true,
          needs_briefing: false
        };
        setActiveSession(updatedSession);
        
        const updatedSessions = sessions.map(s => 
          s.id === activeSession.id ? updatedSession : s
        );
        setSessions(updatedSessions);
        saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions);
        saveToStorage(STORAGE_KEYS.ACTIVE_SESSION, updatedSession);
        console.log('✅ Sessão atualizada como briefing completado');
      }
      
      // Toast de sucesso
      toast({
        title: "Briefing processado!",
        description: "O briefing foi formatado e está pronto para envio.",
      });
      
      console.log('🚀 === FIM DO BRIEFING SUBMIT ===');
    } catch (error) {
      console.error('❌ Erro no processamento do briefing:', error);
      toast({
        title: "Erro no briefing",
        description: "Houve um erro ao processar o briefing. Tente novamente.",
        variant: "destructive",
      });
    }
  };

  const handleContentView = (content: MarketingContent) => {
    setSelectedContent(content);
    setShowContentDialog(true);
  };

  const handleApproveContent = async (content: MarketingContent) => {
    if (!user || !activeSession) return;

    try {
      // Send approval to N8N to trigger save_brain
      const approvalPayload = {
        session_id: activeSession.id,
        user_id: user.id,
        title: activeSession.title, // Session name as document title
        content_id: content.id,
        action: 'approve',
        content: {
          title: content.title,
          content: content.content,
          type: content.type,
          status: 'approved'
        },
        timestamp: new Date().toISOString()
      };

      console.log('📤 Enviando aprovação para N8N:', approvalPayload);
      
      const response = await fetch(N8N_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(approvalPayload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      // Update local content status
      const updatedContents = contents.map(c => 
        c.id === content.id ? { ...c, status: 'approved' as const } : c
      );
      setContents(updatedContents);
      saveToStorage(STORAGE_KEYS.CONTENTS, updatedContents);

      toast({
        title: "Conteúdo aprovado!",
        description: "O plano foi aprovado e será salvo automaticamente.",
      });

    } catch (error) {
      console.error('❌ Erro ao aprovar conteúdo:', error);
      toast({
        title: "Erro na aprovação",
        description: "Falha ao aprovar o conteúdo. Tente novamente.",
        variant: "destructive",
      });
    }
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('pt-BR');
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Carregando...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto p-6">
        {/* Header with N8N Badge */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl font-bold text-slate-900">Marketing Planning</h1>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar - Sessions */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-lg">Sessões</CardTitle>
                <Dialog open={showNewSessionDialog} onOpenChange={setShowNewSessionDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="h-8 w-8 p-0">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Nova Sessão</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <Input
                        placeholder="Título da sessão"
                        value={newSessionTitle}
                        onChange={(e) => setNewSessionTitle(e.target.value)}
                      />
                      <Textarea
                        placeholder="Descrição (opcional)"
                        value={newSessionDescription}
                        onChange={(e) => setNewSessionDescription(e.target.value)}
                      />
                      <Button onClick={createSession} className="w-full">
                        Criar Sessão
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px]">
                  <div className="space-y-2">
                    {sessions.map((session) => (
                      <Card
                        key={session.id}
                        className={`p-3 cursor-pointer transition-colors ${
                          activeSession?.id === session.id 
                            ? 'bg-primary/10 border-primary' 
                            : 'hover:bg-slate-50'
                        }`}
                        onClick={() => switchSession(session)}
                      >
                        <h4 className="font-semibold text-sm">{session.title}</h4>
                        <p className="text-xs text-slate-600 mt-1">
                          {formatTimestamp(session.created_at)}
                        </p>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3">
            {activeSession ? (
              <div className="space-y-6">
                {/* Show Briefing Form if needed */}
                {showBriefing && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <FileText className="w-5 h-5" />
                        Passo 1: Briefing de Marketing
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <PlanningBriefingForm 
                        onSubmit={handleBriefingSubmit} 
                        onCancel={() => setShowBriefing(false)} 
                      />
                    </CardContent>
                  </Card>
                )}

                {/* Chat Interface - only show if briefing is completed */}
                {!showBriefing && (
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                      <CardTitle className="flex items-center gap-2">
                        <MessageSquare className="w-5 h-5" />
                        Passo 2: Chat com Assistente IA
                      </CardTitle>
                      {activeSession.briefing_completed && (
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => setShowBriefing(true)}
                        >
                          <FileText className="w-4 h-4 mr-2" />
                          Novo Briefing
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent>
                      <ScrollArea className="h-[400px] mb-4 p-4 border rounded-lg">
                        <div className="space-y-4">
                          {chatHistory.map((chat) => (
                            <div key={chat.id} className="space-y-2">
                              <div className="flex items-start gap-2">
                                <User className="w-5 h-5 mt-1 text-primary" />
                                <div className="bg-primary/10 p-3 rounded-lg flex-1">
                                  <p className="text-sm">{chat.message}</p>
                                </div>
                              </div>
                               <div className="flex items-start gap-2">
                                 <Bot className="w-5 h-5 mt-1 text-green-600" />
                                 <div className="bg-green-50 p-3 rounded-lg flex-1">
                                   <FormattedText text={chat.response} />
                                 </div>
                               </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                      
                      <div className="flex gap-2">
                        <Textarea
                          placeholder="Digite sua mensagem ou edite o prompt gerado pelo briefing..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          className="min-h-[60px]"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSendMessage();
                            }
                          }}
                        />
                        <Button 
                          onClick={handleSendMessage}
                          disabled={isLoading || !chatInput.trim()}
                          className="px-6"
                        >
                          {isLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                        </Button>
                        {/* Debug buttons - remover após correção */}
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => {
                            console.log('🔍 Estado atual do chatInput:', {
                              length: chatInput.length,
                              preview: chatInput.substring(0, 100),
                              isEmpty: !chatInput.trim()
                            });
                          }}
                        >
                          Debug
                        </Button>
                        <Button 
                          variant="outline" 
                          size="sm"
                          onClick={() => {
                            console.log('🧪 Testando formatter...');
                            const testResult = testFormatter();
                            if (testResult) {
                              setChatInput(testResult);
                              console.log('✅ Prompt de teste aplicado ao chatInput');
                            }
                          }}
                        >
                          Teste
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                 )}

                 {/* Approved Plans Section */}
                 <ApprovedPlansSection />

                 {/* Generated Content */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="w-5 h-5" />
                      Conteúdo Gerado
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {contents
                        .filter(content => content.session_id === activeSession.id)
                        .map((content) => (
                          <Card key={content.id} className="p-4">
                             <div className="flex items-center justify-between">
                               <div className="flex items-center gap-3">
                                 <Badge variant="outline">{content.type}</Badge>
                                 <h4 className="font-semibold">{content.title}</h4>
                                 {content.status === 'approved' && (
                                   <Badge variant="default" className="bg-green-100 text-green-800">
                                     <CheckCircle className="w-3 h-3 mr-1" />
                                     Aprovado
                                   </Badge>
                                 )}
                                <span className="text-sm text-slate-500">
                                  {formatTimestamp(content.created_at)}
                                </span>
                              </div>
                               <div className="flex items-center gap-2">
                                 <Button 
                                   size="sm" 
                                   variant="outline"
                                   onClick={() => handleContentView(content)}
                                 >
                                   <Eye className="w-4 h-4 mr-1" />
                                   Ver
                                 </Button>
                                 {content.status === 'generated' && (
                                   <Button
                                     size="sm"
                                     className="bg-green-600 hover:bg-green-700"
                                     onClick={() => handleApproveContent(content)}
                                   >
                                     <ThumbsUp className="w-4 h-4 mr-2" />
                                     Aprovar e Salvar
                                   </Button>
                                 )}
                               </div>
                            </div>
                          </Card>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="p-12 text-center">
                <MessageSquare className="w-16 h-16 mx-auto text-slate-400 mb-4" />
                <h3 className="text-xl font-semibold mb-2">Nenhuma sessão ativa</h3>
                <p className="text-slate-600 mb-4">
                  Crie uma nova sessão para começar a trabalhar
                </p>
                <Button onClick={() => setShowNewSessionDialog(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Criar Primeira Sessão
                </Button>
              </Card>
            )}
          </div>
        </div>

        {/* Content View Dialog */}
        <Dialog open={showContentDialog} onOpenChange={setShowContentDialog}>
          <DialogContent className="max-w-4xl max-h-[80vh]">
            <DialogHeader>
              <DialogTitle>{selectedContent?.title}</DialogTitle>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh]">
              <pre className="whitespace-pre-wrap text-sm p-4 bg-slate-50 rounded-lg">
                {selectedContent?.content}
              </pre>
            </ScrollArea>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}