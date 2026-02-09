import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Bot, Send, Loader2, Wifi, WifiOff, RefreshCw } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export default function CopilotTest() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMessage, setInputMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [userId] = useState(() => `user_${crypto.randomUUID().slice(0, 8)}`);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const callEdgeFunction = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("copilot-chat", { body });
    if (error) throw new Error(error.message);
    if (!data?.success) throw new Error(data?.error || "Unknown error");
    return data;
  };

  const connect = async () => {
    setIsConnecting(true);
    try {
      // Start conversation (token is acquired server-side)
      const data = await callEdgeFunction({ action: "start-conversation" });
      setConversationId(data.conversationId);
      setIsConnected(true);

      // Add greeting messages from the agent
      const greetings: ChatMessage[] = (data.greeting || []).map((text: string) => ({
        role: "assistant" as const,
        content: text,
        timestamp: new Date(),
      }));

      setMessages([
        {
          role: "assistant",
          content: "Conectado ao Copilot Studio! Envie uma mensagem para começar.",
          timestamp: new Date(),
        },
        ...greetings,
      ]);

      toast({ title: "Conectado!", description: "Conexão autenticada com o Copilot Studio estabelecida." });
    } catch (error) {
      console.error("Connection error:", error);
      toast({
        variant: "destructive",
        title: "Erro de conexão",
        description: error instanceof Error ? error.message : "Falha ao conectar com o Copilot",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const sendMessage = async () => {
    if (!inputMessage.trim() || !conversationId) return;

    const userMsg = inputMessage.trim();
    setInputMessage("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMsg, timestamp: new Date() },
    ]);
    setIsLoading(true);

    try {
      const data = await callEdgeFunction({
        action: "send-message",
        conversationId,
        message: userMsg,
        userId,
      });

      // Direct response from the API - no polling needed
      const responses = data.responses || [];
      const botMessages: ChatMessage[] = responses
        .filter((r: any) => r.text)
        .map((r: any) => ({
          role: "assistant" as const,
          content: r.text,
          timestamp: new Date(),
        }));

      if (botMessages.length === 0) {
        botMessages.push({
          role: "assistant",
          content: "(Sem resposta do agente)",
          timestamp: new Date(),
        });
      }

      setMessages((prev) => [...prev, ...botMessages]);
    } catch (error) {
      console.error("Send error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Erro: ${error instanceof Error ? error.message : "Falha ao enviar mensagem"}`,
          timestamp: new Date(),
        },
      ]);
      toast({
        variant: "destructive",
        title: "Erro ao enviar",
        description: error instanceof Error ? error.message : "Falha ao enviar mensagem",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const disconnect = () => {
    setConversationId(null);
    setIsConnected(false);
    setMessages([]);
  };

  return (
    <div className="container max-w-3xl mx-auto py-8 px-4">
      <Card className="h-[80vh] flex flex-col">
        <CardHeader className="flex-shrink-0 border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Bot className="w-6 h-6 text-primary" />
              Copilot Studio Chat
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant={isConnected ? "default" : "secondary"} className="flex items-center gap-1">
                {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {isConnected ? "Connected" : "Disconnected"}
              </Badge>
              {isConnected ? (
                <Button variant="outline" size="sm" onClick={disconnect}>
                  Disconnect
                </Button>
              ) : (
                <Button size="sm" onClick={connect} disabled={isConnecting}>
                  {isConnecting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Connecting...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      Connect
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Authenticated integration with Microsoft Copilot Studio (Dataverse-backed)
          </p>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 min-h-0">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {!isConnected && messages.length === 0 && (
                <div className="flex items-center justify-center h-full py-20">
                  <div className="text-center space-y-3">
                    <Bot className="w-12 h-12 mx-auto text-muted-foreground" />
                    <p className="text-muted-foreground">
                      Click <strong>Connect</strong> to start an authenticated session with the Copilot agent.
                    </p>
                  </div>
                </div>
              )}
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-4 ${
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                    }`}
                  >
                    {message.role === "assistant" ? (
                      <FormattedText text={message.content} />
                    ) : (
                      <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    )}
                    <p className="text-xs opacity-60 mt-1">
                      {message.timestamp.toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted rounded-lg p-3">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce" />
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:100ms]" />
                      <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:200ms]" />
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          <div className="flex-shrink-0 border-t p-4">
            <div className="flex gap-2">
              <Input
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder={isConnected ? "Type your message..." : "Connect first to chat..."}
                disabled={isLoading || !isConnected}
                className="flex-1"
              />
              <Button
                onClick={sendMessage}
                disabled={isLoading || !inputMessage.trim() || !isConnected}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
