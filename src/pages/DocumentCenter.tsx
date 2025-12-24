import { useState, useRef, useEffect } from "react";
import { 
  Search, 
  Filter, 
  FolderPlus, 
  Upload, 
  ChevronRight, 
  ChevronDown,
  Folder,
  FileText,
  Download,
  Trash2,
  MoreHorizontal,
  ArrowLeft
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { toast } from "sonner";

// Types
interface DocumentFolder {
  id: string;
  name: string;
  parent_id: string | null;
  industry: string | null;
  business_unit: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  type: 'folder';
}

interface DocumentFile {
  id: string;
  folder_id: string | null;
  name: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  industry: string | null;
  business_unit: string | null;
  modified_by: string | null;
  is_recent: boolean;
  created_at: string;
  updated_at: string;
  type: 'file';
}

interface SidebarCategory {
  id: string;
  name: string;
  items: { id: string; name: string }[];
}

// Mock data for localStorage simulation
const STORAGE_KEY = 'document_center_data';

const defaultCategories: SidebarCategory[] = [
  { id: "home", name: "Página Inicial", items: [] },
  { id: "files", name: "Files", items: [] },
  { id: "projects-files", name: "Projects Files", items: [] },
  { id: "products-playbooks", name: "Products & Playbooks", items: [] },
  { id: "brand-resources", name: "Brand Resources", items: [] },
  { id: "projects-forms", name: "Projects Forms", items: [] },
  { id: "login-tools", name: "Login, Tools Repository", items: [] },
  { id: "project-forms-repo", name: "Project Forms Repository", items: [] },
  { 
    id: "uk-space", 
    name: "UK Space", 
    items: [
      { id: "uk-1", name: "London Office" },
      { id: "uk-2", name: "Manchester Hub" }
    ]
  },
  { 
    id: "center-excellence", 
    name: "Center Excellence", 
    items: [
      { id: "ce-1", name: "Best Practices" },
      { id: "ce-2", name: "Templates" }
    ]
  },
];

const defaultFolders: DocumentFolder[] = [
  {
    id: "folder-1",
    name: "Projetos Ativos",
    parent_id: null,
    industry: null,
    business_unit: null,
    created_by: "Sistema",
    created_at: "2023-12-31T10:00:00Z",
    updated_at: "2024-12-05T14:30:00Z",
    type: 'folder'
  },
  {
    id: "folder-2",
    name: "Arquivos do Cliente",
    parent_id: null,
    industry: null,
    business_unit: null,
    created_by: "Sistema",
    created_at: "2024-01-31T10:00:00Z",
    updated_at: "2024-12-05T14:30:00Z",
    type: 'folder'
  },
  {
    id: "folder-3",
    name: "Documentação Técnica",
    parent_id: null,
    industry: null,
    business_unit: null,
    created_by: "Carlos Mendes",
    created_at: "2024-03-14T10:00:00Z",
    updated_at: "2024-12-03T14:30:00Z",
    type: 'folder'
  }
];

const defaultFiles: DocumentFile[] = [
  {
    id: "file-1",
    folder_id: null,
    name: "Proposta Comercial - ABC Corp",
    file_path: "/docs/proposta-abc.pdf",
    file_type: "pdf",
    file_size: 2516582,
    industry: "Tecnologia",
    business_unit: "Consulting",
    modified_by: "Maria Silva",
    is_recent: true,
    created_at: "2024-11-19T10:00:00Z",
    updated_at: "2024-12-04T14:30:00Z",
    type: 'file'
  },
  {
    id: "file-2",
    folder_id: null,
    name: "Contrato de Serviços 2024",
    file_path: "/docs/contrato-2024.docx",
    file_type: "docx",
    file_size: 1887436,
    industry: "Varejo",
    business_unit: "Legal",
    modified_by: "João Santos",
    is_recent: false,
    created_at: "2024-10-14T10:00:00Z",
    updated_at: "2024-12-02T14:30:00Z",
    type: 'file'
  }
];

const DocumentCenter = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [files, setFiles] = useState<DocumentFile[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; type: 'folder' | 'file'; name: string } | null>(null);

  // Load data from localStorage
  useEffect(() => {
    const loadData = () => {
      setIsLoading(true);
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        setFolders(data.folders || []);
        setFiles(data.files || []);
      } else {
        // Initialize with default data
        setFolders(defaultFolders);
        setFiles(defaultFiles);
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          folders: defaultFolders,
          files: defaultFiles
        }));
      }
      setIsLoading(false);
    };
    loadData();
  }, []);

  // Save to localStorage
  const saveData = (newFolders: DocumentFolder[], newFiles: DocumentFile[]) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      folders: newFolders,
      files: newFiles
    }));
  };

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(categoryId)) {
        newSet.delete(categoryId);
      } else {
        newSet.add(categoryId);
      }
      return newSet;
    });
  };

  const handleCreateFolder = () => {
    if (!newFolderName.trim()) return;
    
    const newFolder: DocumentFolder = {
      id: `folder-${Date.now()}`,
      name: newFolderName,
      parent_id: currentFolderId,
      industry: null,
      business_unit: null,
      created_by: user?.email || "Unknown",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      type: 'folder'
    };

    const newFolders = [...folders, newFolder];
    setFolders(newFolders);
    saveData(newFolders, files);
    toast.success("Pasta criada com sucesso!");
    setNewFolderName("");
    setNewFolderDialogOpen(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    const newFiles: DocumentFile[] = [];
    
    for (const file of Array.from(uploadedFiles)) {
      const fileExt = file.name.split('.').pop() || 'unknown';
      
      newFiles.push({
        id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        folder_id: currentFolderId,
        name: file.name,
        file_path: URL.createObjectURL(file),
        file_type: fileExt,
        file_size: file.size,
        industry: null,
        business_unit: null,
        modified_by: user?.email || "Unknown",
        is_recent: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        type: 'file'
      });
    }

    const updatedFiles = [...files, ...newFiles];
    setFiles(updatedFiles);
    saveData(folders, updatedFiles);
    toast.success(`${newFiles.length} arquivo(s) enviado(s) com sucesso!`);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteConfirm = () => {
    if (!itemToDelete) return;

    if (itemToDelete.type === 'folder') {
      const newFolders = folders.filter(f => f.id !== itemToDelete.id);
      setFolders(newFolders);
      saveData(newFolders, files);
      toast.success("Pasta excluída com sucesso!");
    } else {
      const newFiles = files.filter(f => f.id !== itemToDelete.id);
      setFiles(newFiles);
      saveData(folders, newFiles);
      toast.success("Arquivo excluído com sucesso!");
    }

    setDeleteDialogOpen(false);
    setItemToDelete(null);
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileTypeLabel = (type: string | null) => {
    if (!type) return "—";
    const typeMap: Record<string, string> = {
      pdf: "PDF",
      doc: "Word",
      docx: "Word",
      xls: "Excel",
      xlsx: "Excel",
      ppt: "PowerPoint",
      pptx: "PowerPoint",
      jpg: "Image",
      jpeg: "Image",
      png: "Image",
    };
    return typeMap[type.toLowerCase()] || type.toUpperCase();
  };

  const downloadFile = (fileUrl: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Download iniciado!");
  };

  // Filter items based on current folder and search
  const filteredItems = () => {
    const folderItems = folders
      .filter(f => f.parent_id === currentFolderId)
      .map(f => ({ ...f, type: 'folder' as const }));
    
    const fileItems = files
      .filter(f => f.folder_id === currentFolderId)
      .map(f => ({ ...f, type: 'file' as const }));

    const allItems = [...folderItems, ...fileItems];

    if (!searchQuery) return allItems;

    return allItems.filter(item => 
      item.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const items = filteredItems();
  const totalItems = items.length;

  // Get current folder name for breadcrumb
  const currentFolder = currentFolderId ? folders.find(f => f.id === currentFolderId) : null;

  return (
    <div className="flex-1 flex flex-col">
      {/* Page Header */}
      <div className="p-6 border-b border-border">
        <div className="flex items-center gap-4 mb-4">
          {currentFolderId && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const parent = currentFolder?.parent_id || null;
                setCurrentFolderId(parent);
              }}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
          )}
          <PageBreadcrumb items={[
            { label: "Central de Documentos", href: "/document-center" },
            ...(currentFolder ? [{ label: currentFolder.name }] : [])
          ]} />
        </div>

        <h1 className="text-3xl font-bold text-foreground">Central de Documentos</h1>
        <p className="text-muted-foreground mt-1">Pesquise e acesse todos os documentos da empresa</p>
      </div>

      {/* Content Area */}
      <div className="flex-1 flex">
        {/* Document Categories Sidebar */}
        <div className="w-56 border-r border-border bg-muted/30">
          <ScrollArea className="h-[calc(100vh-180px)]">
            <div className="p-4 space-y-1">
              {defaultCategories.map((category) => (
                <div key={category.id}>
                  {category.items.length > 0 ? (
                    <Collapsible 
                      open={expandedCategories.has(category.id)}
                      onOpenChange={() => toggleCategory(category.id)}
                    >
                      <CollapsibleTrigger asChild>
                        <Button
                          variant="ghost"
                          className="w-full justify-between text-sm h-9"
                        >
                          <span className="truncate">{category.name}</span>
                          {expandedCategories.has(category.id) 
                            ? <ChevronDown className="w-4 h-4 shrink-0" />
                            : <ChevronRight className="w-4 h-4 shrink-0" />
                          }
                        </Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="ml-3 space-y-1">
                        {category.items.map(item => (
                          <Button
                            key={item.id}
                            variant="ghost"
                            className="w-full justify-start text-sm h-8 text-muted-foreground"
                          >
                            {item.name}
                          </Button>
                        ))}
                      </CollapsibleContent>
                    </Collapsible>
                  ) : (
                    <Button
                      variant="ghost"
                      className="w-full justify-start text-sm h-9"
                    >
                      {category.name}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Documents Table */}
        <div className="flex-1 p-6">
          <div className="bg-card rounded-lg border border-border">
            {/* Table Header */}
            <div className="p-4 border-b border-border">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold">Central de Documentos</h2>
                  <p className="text-sm text-muted-foreground">Pesquise e acesse todos os documentos da empresa</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setNewFolderDialogOpen(true)}
                  >
                    <FolderPlus className="w-4 h-4 mr-2" />
                    Nova Pasta
                  </Button>
                  <Button 
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Upload
                  </Button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    className="hidden"
                    multiple
                    onChange={handleFileUpload}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input 
                    placeholder="Pesquise documentos, páginas ou projetos..." 
                    className="pl-10"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <Button variant="outline" size="sm">
                  <Filter className="w-4 h-4 mr-2" />
                  Filtros
                </Button>
              </div>
            </div>

            {/* Table Content */}
            <div className="p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-medium">Todos os Documentos</h3>
                  <p className="text-sm text-muted-foreground">{totalItems} itens</p>
                </div>
              </div>

              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">
                  Carregando...
                </div>
              ) : items.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  Nenhum documento encontrado
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>NOME</TableHead>
                      <TableHead>INDUSTRY</TableHead>
                      <TableHead>BU</TableHead>
                      <TableHead>MODIFICADO POR</TableHead>
                      <TableHead>MODIFICADO</TableHead>
                      <TableHead>CRIADO EM</TableHead>
                      <TableHead>TAMANHO</TableHead>
                      <TableHead>TIPO</TableHead>
                      <TableHead className="w-10"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow 
                        key={item.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => {
                          if (item.type === 'folder') {
                            setCurrentFolderId(item.id);
                          }
                        }}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {item.type === 'folder' ? (
                              <Folder className="w-5 h-5 text-amber-500" />
                            ) : (
                              <FileText className="w-5 h-5 text-blue-500" />
                            )}
                            <span className="font-medium">{item.name}</span>
                            {item.type === 'file' && item.is_recent && (
                              <Badge variant="secondary" className="text-xs">Recente</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.industry || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.business_unit || "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.type === 'file' ? item.modified_by || "Sistema" : item.created_by || "Sistema"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(new Date(item.updated_at), "dd 'de' MMM, yyyy", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {format(new Date(item.created_at), "dd 'de' MMM, yyyy", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.type === 'file' 
                            ? formatFileSize(item.file_size) 
                            : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.type === 'folder' 
                            ? "Pasta" 
                            : getFileTypeLabel(item.file_type)}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {item.type === 'file' && (
                                <DropdownMenuItem 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadFile(item.file_path, item.name);
                                  }}
                                >
                                  <Download className="w-4 h-4 mr-2" />
                                  Download
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem 
                                className="text-destructive"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setItemToDelete({ 
                                    id: item.id, 
                                    type: item.type, 
                                    name: item.name 
                                  });
                                  setDeleteDialogOpen(true);
                                }}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Excluir
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* New Folder Dialog */}
      <Dialog open={newFolderDialogOpen} onOpenChange={setNewFolderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Nova Pasta</DialogTitle>
            <DialogDescription>
              Digite um nome para a nova pasta.
            </DialogDescription>
          </DialogHeader>
          <Input 
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nome da pasta"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateFolder();
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewFolderDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateFolder}>
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir "{itemToDelete?.name}"? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DocumentCenter;
