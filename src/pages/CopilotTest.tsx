import { useState, useRef, useEffect, useCallback } from "react";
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
  const [token, setToken] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [userId] = useState(() => `user_${crypto.randomUUID().slice(0, 8)}`);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const processedIdsRef = useRef<Set<string>>(new Set());
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, []);

  const callEdgeFunction = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("copilot-chat", { body });
    if (error) throw new Error(error.message);
    if (!data?.success) throw new Error(data?.error || "Unknown error");
    return data;
  };

  const connect = async () => {
    setIsConnecting(true);
    try {
      // Step 1: Get token
      const tokenData = await callEdgeFunction({ action: "get-token" });
      setToken(tokenData.token);

      // Step 2: Start conversation
      const convData = await callEdgeFunction({
        action: "start-conversation",
        token: tokenData.token,
      });
      setConversationId(convData.conversationId);
      setIsConnected(true);

      setMessages([
        {
          role: "assistant",
          content: "Conectado ao Copilot! Envie uma mensagem para começar.",
          timestamp: new Date(),
        },
      ]);

      // Start polling for responses
      startPolling(tokenData.token, convData.conversationId);

      toast({ title: "Conectado!", description: "Conexão com o Copilot estabelecida." });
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


  const startPolling = useCallback((tkn: string, convId: string) => {
    if (pollingRef.current) clearInterval(pollingRef.current);

    pollingRef.current = setInterval(async () => {
      try {
        const data = await callEdgeFunction({
          action: "get-messages",
          token: tkn,
          conversationId: convId,
        });

        const activities = data.activities || [];
        console.log("Polling activities:", activities.map((a: any) => ({
          id: a.id, type: a.type, fromId: a.from?.id, fromRole: a.from?.role, fromName: a.from?.name, text: a.text?.substring(0, 50)
        })));

        // Filter bot messages only: Direct Line does NOT preserve our from.id,
        // so we must use from.role to distinguish. Bot messages have role "bot" or no role.
        // User messages echoed back have role "user".
        const botMessages = activities.filter(
          (a: any) => a.type === "message" && a.from?.role === "bot"
        );

        // Process all new bot messages we haven't seen yet
        const newMessages = botMessages.filter(
          (msg: any) => msg.id && !processedIdsRef.current.has(msg.id)
        );

        if (newMessages.length > 0) {
          setIsLoading(false);
          setMessages((prev) => {
            const toAdd = newMessages.filter((msg: any) => {
              // Double-check: skip if content already exists in messages
              return !prev.some(
                (m) => m.role === "assistant" && m.content === msg.text
              );
            });

            // Mark all as processed
            newMessages.forEach((msg: any) => processedIdsRef.current.add(msg.id));

            if (toAdd.length === 0) return prev;

            return [
              ...prev,
              ...toAdd.map((msg: any) => ({
                role: "assistant" as const,
                content: msg.text || "(empty response)",
                timestamp: new Date(msg.timestamp || Date.now()),
              })),
            ];
          });
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, 2000);
  }, [userId]);

  const sendMessage = async () => {
    if (!inputMessage.trim() || !token || !conversationId) return;

    const userMsg = inputMessage.trim();
    setInputMessage("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMsg, timestamp: new Date() },
    ]);
    setIsLoading(true);

    try {
      await callEdgeFunction({
        action: "send-message",
        token,
        conversationId,
        message: userMsg,
        userId,
      });
    } catch (error) {
      console.error("Send error:", error);
      setIsLoading(false);
      toast({
        variant: "destructive",
        title: "Erro ao enviar",
        description: error instanceof Error ? error.message : "Falha ao enviar mensagem",
      });
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const disconnect = () => {
    if (pollingRef.current) clearInterval(pollingRef.current);
    setToken(null);
    setConversationId(null);
    setIsConnected(false);
    setMessages([]);
    processedIdsRef.current.clear();
  };

  return (
    <div className="container max-w-3xl mx-auto py-8 px-4">
      <Card className="h-[80vh] flex flex-col">
        <CardHeader className="flex-shrink-0 border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Bot className="w-6 h-6 text-primary" />
              Copilot Test Chat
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
            Direct Line integration test with Microsoft Copilot agent
          </p>
        </CardHeader>

        <CardContent className="flex-1 flex flex-col p-0 min-h-0">
          {/* Messages */}
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4">
              {!isConnected && messages.length === 0 && (
                <div className="flex items-center justify-center h-full py-20">
                  <div className="text-center space-y-3">
                    <Bot className="w-12 h-12 mx-auto text-muted-foreground" />
                    <p className="text-muted-foreground">
                      Click <strong>Connect</strong> to start a conversation with the Copilot agent.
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

          {/* Input */}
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
