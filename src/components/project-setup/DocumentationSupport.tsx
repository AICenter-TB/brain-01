import { FileText, BookOpen, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

const DocumentationSupport = () => {
  const documents = [
    {
      title: "Filling Guide", 
      icon: <BookOpen className="w-5 h-5 text-muted-foreground" />,
      href: "/filling-guide",
      external: false
    }
  ];

  return (
    <div className="bg-muted/30 border border-border rounded-xl p-6 mt-6">
      <h3 className="text-lg font-semibold text-foreground mb-2">
        Support Documentation
      </h3>
      <p className="text-muted-foreground text-sm mb-4">
        To facilitate filling in the basic information, download our templates and reference guides:
      </p>
      
      <div className="grid grid-cols-1 gap-3">
        {documents.map((doc) => (
          <Button
            key={doc.title}
            variant="ghost"
            className="h-auto p-4 justify-start bg-background hover:bg-muted/50 border border-border rounded-lg group"
            asChild
          >
            <a
              href={doc.href}
              target={doc.external ? "_blank" : "_self"}
              rel={doc.external ? "noopener noreferrer" : undefined}
              className="flex items-center gap-3 w-full"
            >
              {doc.icon}
              <div className="flex-1 text-left">
                <div className="font-medium text-foreground text-sm">
                  {doc.title}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
            </a>
          </Button>
        ))}
      </div>
    </div>
  );
};

export default DocumentationSupport;