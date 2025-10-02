import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sparkles, Download, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";

type PrototypeType = "mockup" | "wireframe" | "flowchart" | "architecture";

interface VisualPrototypeGeneratorProps {
  projectId: string;
  projectDescription?: string;
}

export const VisualPrototypeGenerator = ({ projectId, projectDescription }: VisualPrototypeGeneratorProps) => {
  const [prototypeType, setPrototypeType] = useState<PrototypeType>("mockup");
  const [description, setDescription] = useState(projectDescription || "");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const { toast } = useToast();

  const prototypeLabels = {
    mockup: "UI Mockup",
    wireframe: "Wireframe",
    flowchart: "Flow Diagram",
    architecture: "Architecture Diagram"
  };

  const generatePrototype = async () => {
    if (!description.trim()) {
      toast({
        title: "Description Required",
        description: "Please provide a description for the prototype",
        variant: "destructive",
      });
      return;
    }

    setIsGenerating(true);
    
    try {
      // Create a detailed prompt based on the type
      let prompt = "";
      
      switch (prototypeType) {
        case "mockup":
          prompt = `Create a clean, modern UI mockup for: ${description}. High-fidelity design with realistic components, buttons, forms, and navigation. Professional color scheme. Ultra high resolution.`;
          break;
        case "wireframe":
          prompt = `Create a wireframe layout for: ${description}. Simple black and white schematic showing structure, content blocks, navigation, and user flow. Clean lines and annotations. Ultra high resolution.`;
          break;
        case "flowchart":
          prompt = `Create a professional flowchart diagram for: ${description}. Clear boxes, decision points, arrows showing process flow. Use standard flowchart symbols. Clean and organized layout. Ultra high resolution.`;
          break;
        case "architecture":
          prompt = `Create a system architecture diagram for: ${description}. Show components, databases, APIs, microservices, and data flow. Professional technical diagram style. Ultra high resolution.`;
          break;
      }

      // Call the edge function to generate the image
      const { data, error } = await supabase.functions.invoke(
        "generate-prototype-visual",
        {
          body: {
            prompt,
            projectId,
            prototypeType,
          },
        }
      );

      if (error) {
        console.error("Error generating prototype:", error);
        throw new Error(error.message || "Failed to generate prototype");
      }

      if (!data?.imageUrl) {
        throw new Error("No image URL returned from the server");
      }
      setGeneratedImage(data.imageUrl);

      toast({
        title: "Prototype Generated",
        description: "Your visual prototype has been created successfully",
      });
    } catch (error) {
      console.error("Error generating prototype:", error);
      toast({
        title: "Generation Failed",
        description: "There was an error generating the prototype. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadPrototype = () => {
    if (!generatedImage) return;
    
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `${prototypeType}-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          Visual Prototype Generator
        </CardTitle>
        <CardDescription>
          Generate mockups, wireframes, flowcharts, and architecture diagrams using AI
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Prototype Type Selector */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Prototype Type</label>
          <Select value={prototypeType} onValueChange={(value) => setPrototypeType(value as PrototypeType)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mockup">UI Mockup</SelectItem>
              <SelectItem value="wireframe">Wireframe</SelectItem>
              <SelectItem value="flowchart">Flow Diagram</SelectItem>
              <SelectItem value="architecture">Architecture Diagram</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Description Input */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Description</label>
          <Textarea
            placeholder="Describe what you want to visualize..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            className="resize-none"
          />
        </div>

        {/* Generate Button */}
        <Button 
          onClick={generatePrototype} 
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
              <Sparkles className="h-4 w-4 mr-2" />
              Generate {prototypeLabels[prototypeType]}
            </>
          )}
        </Button>

        {/* Generated Image Display */}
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
                alt={`Generated ${prototypeType}`}
                className="w-full h-auto"
              />
            </div>
            <Button onClick={downloadPrototype} variant="outline" className="w-full">
              <Download className="h-4 w-4 mr-2" />
              Download Prototype
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
