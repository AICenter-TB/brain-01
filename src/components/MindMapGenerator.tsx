import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Brain, Download, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

interface MindMapGeneratorProps {
  projectId: string;
  projectDescription?: string;
}

export const MindMapGenerator = ({ projectId, projectDescription }: MindMapGeneratorProps) => {
  const [description, setDescription] = useState(projectDescription || "");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const { toast } = useToast();

  const generateMindMap = async () => {
    if (!description.trim()) {
      toast({
        title: "Description Required",
        description: "Please provide a description for the mind map",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    
    try {
      const prompt = `Create a professional mind map diagram for: ${description}. 
      Use a central node with main branches radiating outward. 
      Include hierarchical organization with clear labels and connections. 
      Use colors to differentiate categories. 
      Clean, organized layout with professional styling. 
      Ultra high resolution.`;

      const { data, error } = await supabase.functions.invoke(
        "generate-prototype-visual",
        {
          body: {
            prompt,
            projectId,
            prototypeType: "mindmap",
          },
        }
      );

      if (error) {
        console.error("Error generating mind map:", error);
        throw new Error(error.message || "Failed to generate mind map");
      }

      if (!data?.imageUrl) {
        throw new Error("No image URL returned from the server");
      }

      setGeneratedImage(data.imageUrl);

      toast({
        title: "Mind Map Generated",
        description: "Your mind map has been created successfully",
      });
    } catch (error) {
      console.error("Error generating mind map:", error);
      toast({
        title: "Generation Failed",
        description: "There was an error generating the mind map. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadMindMap = () => {
    if (!generatedImage) return;
    
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `mindmap-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Brain className="h-5 w-5" />
          Mind Map Generator
        </CardTitle>
        <CardDescription>
          Generate visual mind maps to organize project ideas and concepts
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <label className="text-sm font-medium">Description</label>
          <Textarea
            placeholder="Describe the concepts you want to map..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="resize-none"
          />
        </div>

        <Button 
          onClick={generateMindMap} 
          disabled={isGenerating || !description.trim()}
          className="w-full"
        >
          {isGenerating ? (
            <>
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Brain className="h-4 w-4 mr-2" />
              Generate Mind Map
            </>
          )}
        </Button>

        {isGenerating && (
          <div className="space-y-2">
            <Skeleton className="w-full h-[400px] rounded-lg" />
          </div>
        )}

        {generatedImage && !isGenerating && (
          <div className="space-y-4">
            <div className="border rounded-lg overflow-hidden">
              <img 
                src={generatedImage} 
                alt="Generated Mind Map"
                className="w-full h-auto"
              />
            </div>
            <Button onClick={downloadMindMap} variant="outline" className="w-full">
              <Download className="h-4 w-4 mr-2" />
              Download Mind Map
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
