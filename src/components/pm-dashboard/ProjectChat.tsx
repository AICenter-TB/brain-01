/**
 * ProjectChat - Chat com assistente IA sobre o projeto
 * 
 * SEGURANÇA: Migrado para arquitetura Keyless usando entityApi.
 * Não expõe VITE_SUPABASE_ANON_KEY no frontend.
 */

import { useState, useRef, useEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Loader2, Bot, User, Layers, Users, Target, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { FormattedText } from "@/components/FormattedText";
import { entityApi } from "@/lib/secureClient";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ProjectChatProps {
  projectData: any;
}

const SUGGESTIONS = [
  { label: "Ask about stages", icon: Layers, query: "What are the current stages of this project and their status?" },
  { label: "Ask about team", icon: Users, query: "Who are the team members and what are their roles?" },
  { label: "Ask about objectives", icon: Target, query: "What are the main objectives and priorities of this project?" },
  { label: "Ask about tasks", icon: ListChecks, query: "What is the status of all tasks across deliverables?" },
];

export function ProjectChat({ projectData }: ProjectChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Build enriched context with tasks and deliverables
  const enrichedProjectData = useMemo(() => {
    if (!projectData) return projectData;
    return {
      ...projectData,
      // Flatten deliverables + tasks for richer context
      _enriched_summary: {
        total_deliverables: projectData.project_deliverables?.length || 0,
        total_tasks: projectData.project_deliverables?.reduce(
          (acc: number, d: any) => acc + (d.project_tasks?.length || 0), 0
        ) || 0,
        completed_tasks: projectData.project_deliverables?.reduce(
          (acc: number, d: any) => acc + (d.project_tasks?.filter((t: any) => t.status === 'completed')?.length || 0), 0
        ) || 0,
        team_count: projectData.project_team_members?.length || projectData.team_members?.length || 0,
      },
    };
  }, [projectData]);

  const handleSend = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText || isLoading) return;

    const userMessage: Message = { role: "user", content: messageText };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await entityApi.call('project-chat', 'enviar', {
        messages: [...messages, userMessage],
        projectData: enrichedProjectData,
      });

      if (response.error) {
        if (response.error.includes('429') || response.error.includes('rate limit')) {
          toast.error("Rate limit exceeded. Please try again later.");
          setMessages((prev) => prev.slice(0, -1));
          return;
        }
        if (response.error.includes('402') || response.error.includes('credits')) {
          toast.error("AI credits depleted. Please contact support.");
          setMessages((prev) => prev.slice(0, -1));
          return;
        }
        throw new Error(response.error);
      }

      const assistantContent = response.data?.content || response.data?.response || 'Unable to get response. Please try again.';
      setMessages((prev) => [...prev, { role: "assistant", content: assistantContent }]);

    } catch (error) {
      console.error("Chat error:", error);
      toast.error("Failed to send message");
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">

      <ScrollArea className="flex-1 pr-2 py-3 min-h-0" ref={scrollRef}>
        <div className="space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4 py-2">
              <div className="text-center text-muted-foreground">
                <Bot className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-medium">Ask me anything about this project</p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <Button
                    key={s.label}
                    variant="outline"
                    size="sm"
                    className="h-auto py-2 px-2.5 text-[10px] justify-start gap-1.5 text-muted-foreground hover:text-foreground hover:border-primary/40"
                    onClick={() => handleSend(s.query)}
                    disabled={isLoading}
                  >
                    <s.icon className="h-3 w-3 shrink-0 text-primary/70" />
                    <span className="truncate">{s.label}</span>
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              {message.role === "assistant" && (
                <div className="flex-shrink-0">
                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                </div>
              )}
              <div
                className={`rounded-lg px-4 py-2 max-w-[80%] ${
                  message.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                }`}
              >
                {message.role === "user" ? (
                  <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                ) : (
                  <FormattedText text={message.content} className="text-sm" />
                )}
              </div>
              {message.role === "user" && (
                <div className="flex-shrink-0">
                  <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                    <User className="h-4 w-4" />
                  </div>
                </div>
              )}
            </div>
          ))}
          {isLoading && messages[messages.length - 1]?.role === "user" && (
            <div className="flex gap-3 justify-start">
              <div className="flex-shrink-0">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                  <Bot className="h-4 w-4 text-primary" />
                </div>
              </div>
              <div className="rounded-lg px-4 py-2 bg-muted">
                <div className="flex gap-1">
                  <span className="h-1.5 w-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 bg-primary rounded-full animate-bounce" />
                </div>
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="flex gap-2 pt-3 border-t flex-shrink-0">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about stages, team, objectives..."
          disabled={isLoading}
          className="min-h-[36px] max-h-[72px] resize-none text-sm py-2"
          rows={1}
        />
        <Button 
          onClick={() => handleSend()} 
          disabled={isLoading || !input.trim()} 
          size="sm"
          className="h-9 w-9 p-0 shrink-0 self-end"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
