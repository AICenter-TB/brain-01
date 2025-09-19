import { useState, useRef, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, Info, Download, BookOpen, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { step5Schema, type Step5FormData } from "@/lib/validation/projectSchemas";

interface PreferencesFormProps {
  onSubmit: (data: Step5FormData) => void;
  onValidationChange?: (isValid: boolean, data: Step5FormData | null) => void;
  defaultValues?: Step5FormData;
}


const COMMUNICATION_STYLES = [
  {
    value: "formal",
    title: "Formal",
    description: "Structured and documented communication"
  },
  {
    value: "informal", 
    title: "Informal",
    description: "Casual and direct communication"
  },
  {
    value: "mista",
    title: "Mixed", 
    description: "Formal when necessary, informal day-to-day"
  }
];

const PreferencesForm = ({ onSubmit, onValidationChange, defaultValues }: PreferencesFormProps) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  

  const form = useForm<Step5FormData>({
    resolver: zodResolver(step5Schema),
    defaultValues: defaultValues,
    mode: "onChange"
  });

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isValid }
  } = form;

  // Watch specific field for validation
  const comunicacao = watch("comunicacao");

  // Enhanced validation check with proper timing
  const handleValidationCheck = () => {
    if (onValidationChange) {
      // Use timeout to ensure the value has been properly set
      setTimeout(() => {
        const currentValue = watch("comunicacao");
        const hasValue = !!currentValue;
        const formData = hasValue ? { comunicacao: currentValue } : null;
        onValidationChange(hasValue, formData);
      }, 10);
    }
  };

  const handleFormSubmit = (data: Step5FormData) => {
    const finalData = {
      ...data,
      agentesIA: []
    };
    onSubmit(finalData);
  };


  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/json") {
      toast({
        variant: "destructive",
        title: "Invalid file",
        description: "Select a JSON file."
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        
        if (data.preferencias) {
          const { comunicacao } = data.preferencias;
          
          if (comunicacao) {
            setValue("comunicacao", comunicacao);
          }
          
          toast({
            title: "File loaded",
            description: "Preferences imported successfully!"
          });
        } else {
          throw new Error("Formato inválido");
        }
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Invalid file",
          description: "Use JSON in the expected format."
        });
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const template = {
      preferencias: {
        comunicacao: "mista"
      }
    };
    
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-preferencias.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="w-full rounded-2xl border-border bg-card">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-coral text-coral-foreground rounded-full flex items-center justify-center text-sm font-medium">
              5
            </div>
            <div>
              <h2 className="text-xl font-semibold text-foreground">Preferences</h2>
              <p className="text-sm text-muted-foreground">Advanced settings</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleDownloadTemplate}
              className="flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              Template
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleUploadClick}
              className="flex items-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Upload Information
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-8">
        <Form {...form}>
          <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-8">
            
            <FormField
              control={control}
              name="comunicacao"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-base font-medium text-foreground">
                    Communication Style *
                  </FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={(value) => {
                        field.onChange(value);
                        // Trigger validation after value change
                        requestAnimationFrame(handleValidationCheck);
                      }}
                      value={field.value}
                      className="grid gap-3 mt-2"
                    >
                      {COMMUNICATION_STYLES.map((style) => (
                        <div key={style.value} className="flex items-center space-x-3">
                          <RadioGroupItem 
                            value={style.value} 
                            id={style.value}
                          />
                          <Label
                            htmlFor={style.value}
                            className={`flex-1 cursor-pointer p-4 rounded-xl border-2 transition-all ${
                              field.value === style.value
                                ? 'border-coral bg-coral/5 text-foreground'
                                : 'border-border hover:border-border/80'
                            }`}
                          >
                            <div className="font-medium">{style.title}</div>
                            <div className="text-sm text-muted-foreground mt-1">{style.description}</div>
                          </Label>
                        </div>
                      ))}
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

          </form>
        </Form>

        {/* Documentation Support */}
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 mb-6">
          <h3 className="text-lg font-semibold text-foreground mb-2 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" />
            Support Documentation
          </h3>
          <p className="text-muted-foreground text-sm mb-4">
            To help define preferences, download our reference materials:
          </p>
          <div className="flex gap-3 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="border-primary/30 text-primary hover:bg-primary/10"
              onClick={() => window.open("/docs/template-preferencias.pdf", "_blank")}
            >
              <FileText className="w-4 h-4 mr-2" />
              Preferences Template
            </Button>
            <Button
              type="button"
              variant="outline" 
              size="sm"
              className="border-primary/30 text-primary hover:bg-primary/10"
              onClick={() => window.open("/docs/guia-preferencias.pdf", "_blank")}
            >
              <BookOpen className="w-4 h-4 mr-2" />
              Preferences Guide
            </Button>
          </div>
        </div>

        {/* Tip */}
        <div className="flex items-start gap-3 p-4 bg-muted/50 rounded-xl">
          <Info className="w-5 h-5 text-muted-foreground mt-0.5 flex-shrink-0" />
          <p className="text-sm text-muted-foreground">
            Define a communication style consistent with the client's culture.
          </p>
        </div>
        
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileUpload}
          className="hidden"
        />
      </CardContent>
    </Card>
  );
};

export default PreferencesForm;