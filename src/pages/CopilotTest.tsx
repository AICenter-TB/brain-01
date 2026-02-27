import { useState, useRef, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Bot, Send, Loader2, LogIn, ExternalLink } from "lucide-react";
import { FormattedText } from "@/components/FormattedText";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Message {
  role: "user" | "assistant";
  content: string;
  requiresAuth?: boolean;
  oauthSignInUrl?: string;
}

export default function CopilotTest() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversationToken, setConversationToken] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [waitingForCode, setWaitingForCode] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    startConversation();
  }, []);

  const startConversation = async () => {
    setIsStarting(true);
    try {
      const { data, error } = await supabase.functions.invoke("copilot-chat", {
        body: { action: "start" },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Failed to start conversation");

      setConversationId(data.conversationId);
      setConversationToken(data.token);
      setMessages([
        {
          role: "assistant",
          content: "Hello! I'm **Agente_KM**, your Knowledge Management assistant. How can I help you today?",
        },
      ]);
    } catch (error: any) {
      console.error("Start conversation error:", error);
      toast({
        variant: "destructive",
        title: "Connection Error",
        description: error.message || "Failed to connect to Copilot agent.",
      });
      setMessages([
        {
          role: "assistant",
          content: `⚠️ Failed to connect to the agent: ${error.message}. Please try refreshing the page.`,
        },
      ]);
    } finally {
      setIsStarting(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !conversationId || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    // If waiting for validation code, just send it as a normal message
    if (waitingForCode) {
      setWaitingForCode(false);
    }

    try {
      const { data, error } = await supabase.functions.invoke("copilot-chat", {
        body: {
          action: "send",
          conversationId,
          message: userMessage,
          token: conversationToken,
          watermark,
        },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || "Failed to send message");

      if (data.watermark) setWatermark(data.watermark);

      if (data.requiresAuth) {
        setWaitingForCode(true);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.response,
            requiresAuth: true,
            oauthSignInUrl: data.oauthSignInUrl,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: data.response },
        ]);
      }
    } catch (error: any) {
      console.error("Send message error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `⚠️ Error: ${error.message}. Please try again.`,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = (url: string) => {
    window.open(url, "_blank", "width=600,height=700");
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="p-6 flex flex-col h-[calc(100vh-3.5rem)]">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Bot className="w-6 h-6" />
          Copilot Studio – Agente_KM
        </h1>
        <p className="text-sm text-muted-foreground">
          Connected to the Copilot Studio agent via authenticated API.
        </p>
      </div>

      <Card className="flex-1 flex flex-col min-h-0">
        <CardContent className="flex-1 flex flex-col p-4 min-h-0">
          <ScrollArea className="flex-1 pr-2 mb-4">
            <div className="space-y-4">
              {isStarting && (
                <div className="flex justify-center py-8">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Connecting to agent...</span>
                  </div>
                </div>
              )}
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg p-4 overflow-hidden break-words ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                    }`}
                  >
                    {msg.role === "assistant" ? (
                      <div className="space-y-3">
                        <FormattedText text={msg.content} />
                        {msg.requiresAuth && msg.oauthSignInUrl && (
                          <div className="flex flex-col gap-2 pt-2 border-t border-border">
                            <Button
                              variant="default"
                              size="sm"
                              className="w-fit gap-2"
                              onClick={() => handleSignIn(msg.oauthSignInUrl!)}
                            >
                              <LogIn className="w-4 h-4" />
                              Sign In with Microsoft
                              <ExternalLink className="w-3 h-3" />
                            </Button>
                            <p className="text-xs text-muted-foreground">
                              After signing in, paste the validation code below to continue.
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    )}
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

          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={
                !conversationId
                  ? "Connecting..."
                  : waitingForCode
                  ? "Paste the validation code here..."
                  : "Type your message..."
              }
              disabled={isLoading || !conversationId}
              className="flex-1"
            />
            <Button
              onClick={sendMessage}
              disabled={isLoading || !input.trim() || !conversationId}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
