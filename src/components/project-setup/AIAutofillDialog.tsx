import { useState } from "react";
import { Sparkles, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface AIAutofillDialogProps {
  onDataGenerated: (data: GeneratedProjectData) => void;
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
  teamMembers: Array<{
    nome: string;
    email: string;
    papel: string;
    permissoes: string[];
  }>;
  etapas: Array<{
    nome: string;
    descricao: string;
    inicio: string;
    fimPrevisto: string;
  }>;
  preferences: {
    comunicacao: "formal" | "informal" | "mista";
  };
}

export function AIAutofillDialog({ onDataGenerated }: AIAutofillDialogProps) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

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

    try {
      const { data, error } = await supabase.functions.invoke("generate-project-autofill", {
        body: { projectDescription: description },
      });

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
        description: "All fields have been filled. Review and adjust as needed.",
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
          title="AI Auto-fill"
        >
          <Sparkles className="w-4 h-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            AI Project Assistant
          </DialogTitle>
          <DialogDescription>
            Describe your project idea and our AI will fill in all the fields for you. You can review and adjust everything afterwards.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label htmlFor="project-description" className="text-sm font-medium">
              What is your project about?
            </label>
            <Textarea
              id="project-description"
              placeholder="Example: A digital transformation project for a retail company to implement e-commerce and improve customer experience through AI-powered recommendations..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={5}
              className="resize-none"
              disabled={isLoading}
            />
            <p className="text-xs text-muted-foreground">
              Be as detailed as possible for better results
            </p>
          </div>

          <Button
            onClick={handleGenerate}
            disabled={isLoading || description.trim().length < 10}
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
  );
}
