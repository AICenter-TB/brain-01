import { useState, useRef } from "react";
import { Sparkles, Loader2, Mic, MicOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
}

export function AIAutofillDialog({ onDataGenerated, onClearData }: AIAutofillDialogProps) {
  const [open, setOpen] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const clickTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { toast } = useToast();

  const handleClick = () => {
    if (clickTimeoutRef.current) {
      // Double click detected - clear timeout and show clear dialog
      clearTimeout(clickTimeoutRef.current);
      clickTimeoutRef.current = null;
      setClearDialogOpen(true);
    } else {
      // First click - set timeout
      clickTimeoutRef.current = setTimeout(() => {
        clickTimeoutRef.current = null;
        setOpen(true);
      }, 250);
    }
  };

  const handleClearConfirm = () => {
    if (onClearData) {
      onClearData();
      toast({
        title: "Data cleared",
        description: "All AI-generated fields have been reset.",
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

    // Timeout de 35 segundos no frontend (5s a mais que o backend)
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("Request timed out. Please try again.")), 35000);
    });

    try {
      const invokePromise = supabase.functions.invoke("generate-project-autofill", {
        body: { projectDescription: description },
      });

      // Race entre a chamada e o timeout
      const { data, error } = await Promise.race([invokePromise, timeoutPromise]) as any;

      if (error) {
        throw error;
      }

      if (!data?.success || !data?.data) {
        throw new Error(data?.error || "Failed to generate project data");
      }

      onDataGenerated(data.data);
      setOpen(false);
      setDescription("");

      toast({
        title: "Project data generated!",
        description: "Steps 1 and 2 have been filled. Complete the remaining steps manually.",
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

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm'
      });

      const chunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        setIsTranscribing(true);
        const audioBlob = new Blob(chunks, { type: 'audio/webm' });
        
        // Stop all tracks
        stream.getTracks().forEach(track => track.stop());

        try {
          // Convert blob to base64
          const reader = new FileReader();
          reader.onload = async () => {
            const base64Audio = (reader.result as string).split(',')[1];

            const { data, error } = await supabase.functions.invoke('transcribe-audio', {
              body: { audio: base64Audio }
            });

            if (error) throw error;

            if (data.text && data.text.trim()) {
              setDescription(prev => prev ? `${prev} ${data.text}` : data.text);
            }

            setIsTranscribing(false);
          };

          reader.onerror = () => {
            throw new Error('Error processing audio');
          };

          reader.readAsDataURL(audioBlob);

        } catch (error: any) {
          console.error('Error transcribing audio:', error);
          toast({
            title: "Transcription error",
            description: error.message || "Error transcribing audio",
            variant: "destructive",
          });
          setIsTranscribing(false);
        }
      };

      // Store mediaRecorder reference for stopping
      (window as any).__mediaRecorder = mediaRecorder;
      (window as any).__mediaStream = stream;

      mediaRecorder.start(250);
      setIsRecording(true);

    } catch (error) {
      console.error('Error starting recording:', error);
      toast({
        title: "Error",
        description: "Could not access microphone. Check permissions.",
        variant: "destructive",
      });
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
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
          title="Click: AI Auto-fill | Double-click: Clear data"
        >
          <Sparkles className="w-4 h-4" />
        </button>
        <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            AI Project Assistant
          </DialogTitle>
          <DialogDescription>
            Describe your project idea and our AI will fill in Steps 1 (Basic Info) and 2 (Scope & Objectives) for you. Complete the remaining steps manually.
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
                placeholder="Example: A digital transformation project for a retail company to implement e-commerce and improve customer experience through AI-powered recommendations..."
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
          <AlertDialogTitle>Clear AI-generated data?</AlertDialogTitle>
          <AlertDialogDescription>
            This will reset all fields that were filled by the AI assistant (Basic Info and Scope & Objectives). This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleClearConfirm}>
            Clear Data
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
  );
}
