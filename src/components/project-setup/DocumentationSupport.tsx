import { FileText, BookOpen, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";

const DocumentationSupport = () => {
  const documents = [
    {
      title: "Template de Projeto",
      icon: <FileText className="w-5 h-5 text-slate-600" />,
      href: "/docs/template-projeto.pdf"
    },
    {
      title: "Guia de Preenchimento", 
      icon: <BookOpen className="w-5 h-5 text-slate-600" />,
      href: "/docs/guia-preenchimento.pdf"
    }
  ];

  return (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 mt-6">
      <h3 className="text-lg font-semibold text-[#110039] mb-2">
        Documentação de Apoio
      </h3>
      <p className="text-slate-600 text-sm mb-4">
        Para facilitar o preenchimento das informações básicas, baixe nossos templates e guias de referências:
      </p>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {documents.map((doc) => (
          <Button
            key={doc.title}
            variant="ghost"
            className="h-auto p-4 justify-start bg-white hover:bg-blue-100 border border-blue-200 rounded-lg group"
            asChild
          >
            <a
              href={doc.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 w-full"
            >
              {doc.icon}
              <div className="flex-1 text-left">
                <div className="font-medium text-slate-700 text-sm">
                  {doc.title}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition-colors" />
            </a>
          </Button>
        ))}
      </div>
    </div>
  );
};

export default DocumentationSupport;