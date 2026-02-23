import { useState, useRef, useCallback } from "react";
import { Sparkles, Loader2, Mic, MicOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface AIAutofillDialogProps {
  onDataGenerated: (data: GeneratedProjectData) => void;
  onClearData?: () => void;
}

export interface GeneratedProjectData {
  basicInfo: {
    nomeProjeto: string;
    tipoProjeto: string;
    cliente: string;
    setor: string;
    descricao: string;
  };
  scopeObjectives: {
    areasFoco: string[];
    prioridades: string[];
    objetivosEspecificos: string[];
    dataInicio: string;
    dataFimPrevista: string;
  };
  structure?: {
    methodologyIds: string[];
    deliverables: Array<{
      templateCategoryId: string;
      methodologyId: string;
      name: string;
      description?: string;
      color?: string;
      icon?: string;
      iconUrl?: string;
    }>;
    tasks: Array<{
      templateStageId: string;
      templateAgentId: string;
      templateCategoryId: string;
      name: string;
      description?: string;
      isPlus: boolean;
      color?: string;
      icon?: string;
      orderIndex: number;
    }>;
  };
}

export function AIAutofillDialog({ onDataGenerated, onClearData }: AIAutofillDialogProps) {
  const [open, setOpen] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const clickCountRef = useRef(0);
  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const { toast } = useToast();

  const handleClick = useCallback(() => {
    clickCountRef.current += 1;

    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
    }

    clickTimerRef.current = setTimeout(() => {
      const clicks = clickCountRef.current;
      clickCountRef.current = 0;

      if (clicks >= 3) {
        // Triple click → clear all
        setClearDialogOpen(true);
      } else if (clicks === 2) {
        // Double click → open modal
        setOpen(true);
      }
      // Single click → nothing (hidden icon)
    }, 300);
  }, []);

  const handleClearConfirm = () => {
    if (onClearData) {
      onClearData();
      toast({
        title: "Data cleared",
        description: "All fields have been reset.",
      });
    }
    setClearDialogOpen(false);
  };

  const handleGenerate = async () => {
    if (description.trim().length < 10) {
      toast({
        variant: "destructive",
        title: "Description too short",
        description: "Please provide a more detailed description of your project.",
      });
      return;
    }

    setIsLoading(true);

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Request timed out. Please try again.")), 300000);
    });

    try {
      const invokePromise = supabase.functions.invoke("generate-project-autofill", {
        body: { projectDescription: description },
      });

      const { data, error } = await Promise.race([invokePromise, timeoutPromise]) as any;

      if (error) throw error;

      if (!data?.success || !data?.data) {
        throw new Error(data?.error || "Failed to generate project data");
      }

      onDataGenerated(data.data);
      setOpen(false);
      setDescription("");

      toast({
        title: "Project data generated!",
        description: "All steps have been filled with AI. Review and adjust as needed.",
      });
    } catch (error) {
      console.error("Error generating project:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to generate project data. Please try again.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        }
      });

      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        setIsTranscribing(true);
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());

        try {
          const reader = new FileReader();
          reader.onload = async () => {
            const base64Audio = (reader.result as string).split(',')[1];
            const { data, error } = await supabase.functions.invoke('transcribe-audio', {
              body: { audio: base64Audio }
            });
            if (error) throw error;
            if (data.text?.trim()) {
              setDescription(prev => prev ? `${prev} ${data.text}` : data.text);
            }
            setIsTranscribing(false);
          };
          reader.onerror = () => { throw new Error('Error processing audio'); };
          reader.readAsDataURL(audioBlob);
        } catch (error: any) {
          toast({ title: "Transcription error", description: error.message, variant: "destructive" });
          setIsTranscribing(false);
        }
      };

      (window as any).__mediaRecorder = mediaRecorder;
      mediaRecorder.start(250);
      setIsRecording(true);
    } catch (error) {
      toast({ title: "Error", description: "Could not access microphone.", variant: "destructive" });
    }
  };

  const stopRecording = () => {
    const mediaRecorder = (window as any).__mediaRecorder as MediaRecorder;
    if (mediaRecorder && isRecording) {
      mediaRecorder.stop();
      setIsRecording(false);
    }
  };

  const toggleRecording = () => {
    if (isRecording) stopRecording(); else startRecording();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center w-5 h-5 rounded text-muted-foreground/40 hover:text-primary/60 transition-colors"
          title="Double-click: AI Auto-fill | Triple-click: Clear all"
        >
          <Sparkles className="w-3 h-3" />
        </button>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              AI Project Assistant
            </DialogTitle>
            <DialogDescription>
              Describe your project and our AI will fill in all steps for you. Review and adjust as needed.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="project-description" className="text-sm font-medium">
                What is your project about?
              </label>
              <div className="relative">
                <Textarea
                  id="project-description"
                  placeholder="Example: A digital transformation project for a retail company to implement e-commerce and improve customer experience..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={5}
                  className="resize-none pr-12"
                  disabled={isLoading || isTranscribing}
                />
                <Button
                  type="button"
                  variant={isRecording ? "destructive" : "ghost"}
                  size="icon"
                  className="absolute right-2 top-2"
                  onClick={toggleRecording}
                  disabled={isLoading || isTranscribing}
                  title={isRecording ? "Stop recording" : "Start voice input"}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isRecording ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Type or use voice input. Be as detailed as possible for better results.
              </p>
            </div>

            <Button
              onClick={handleGenerate}
              disabled={isLoading || isTranscribing || description.trim().length < 10}
              className="w-full"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Generate Project
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all project data?</AlertDialogTitle>
            <AlertDialogDescription>
              This will reset ALL fields across all steps (Basic Info, Team, Structure). This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleClearConfirm}>
              Clear All Data
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}