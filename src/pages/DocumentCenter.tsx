import { useState, useRef } from "react";
import { 
  ArrowLeft, 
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
  Moon,
  Sun,
  LogOut,
  User
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useDocumentCenter, DocumentFolder, DocumentFile } from "@/hooks/useDocumentCenter";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "next-themes";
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
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const DocumentCenter = () => {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const {
    folders,
    files,
    currentFolderId,
    setCurrentFolderId,
    searchQuery,
    searchDocuments,
    isLoading,
    sidebarCategories,
    createFolder,
    uploadFile,
    deleteFile,
    deleteFolder,
    downloadFile,
    filteredItems
  } = useDocumentCenter();

  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; type: 'folder' | 'file'; name: string } | null>(null);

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

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await createFolder(newFolderName, currentFolderId);
    setNewFolderName("");
    setNewFolderDialogOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of Array.from(files)) {
      await uploadFile(file, currentFolderId);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;

    if (itemToDelete.type === 'folder') {
      await deleteFolder(itemToDelete.id);
    } else {
      await deleteFile(itemToDelete.id);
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
      folder: "Pasta"
    };
    return typeMap[type.toLowerCase()] || type.toUpperCase();
  };

  const items = filteredItems();
  const totalItems = items.length;

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="w-64 border-r border-border bg-card flex flex-col">
        <div className="p-4 border-b border-border">
          <Button 
            variant="ghost" 
            className="w-full justify-start gap-2"
            onClick={() => navigate('/projects/new')}
          >
            <span className="text-lg">+</span>
            Create Project
          </Button>
        </div>

        <nav className="flex-1 p-2">
          <Button 
            variant="default" 
            className="w-full justify-start gap-2 mb-2"
            onClick={() => navigate('/projects')}
          >
            Dashboard
          </Button>

          <div className="space-y-1">
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-2"
              onClick={() => navigate('/projects')}
            >
              My Projects
            </Button>
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-2"
              onClick={() => navigate('/backoffice')}
            >
              BackOffice
            </Button>
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-2"
              onClick={() => navigate('/pm-dashboard')}
            >
              PM/PO Dashboard
            </Button>
            <Button 
              variant="ghost" 
              className="w-full justify-start gap-2"
              onClick={() => navigate('/admin')}
            >
              Admin Panel
            </Button>
          </div>
        </nav>

        <div className="p-4 border-t border-border space-y-2">
          <Button 
            variant="ghost" 
            className="w-full justify-start gap-2"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            Dark Mode
          </Button>

          <div className="flex items-center gap-2 px-2 py-2">
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.email?.split('@')[0]}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
          </div>

          <Button 
            variant="ghost" 
            className="w-full justify-start gap-2 text-destructive hover:text-destructive"
            onClick={() => signOut()}
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-border">
          <div className="flex items-center gap-3 mb-4">
            <Button variant="ghost" size="sm" onClick={() => navigate("/")}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <Badge className="bg-primary/10 text-primary hover:bg-primary/20">
              Central de Documento
            </Badge>
          </div>

          <h1 className="text-3xl font-bold text-foreground">Central de Documentos</h1>
          <p className="text-muted-foreground mt-1">Welcome back! Here's what's happening with your AI agents today</p>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex">
          {/* Document Sidebar */}
          <div className="w-56 border-r border-border p-4">
            <ScrollArea className="h-[calc(100vh-220px)]">
              <div className="space-y-1">
                {sidebarCategories.map((category) => (
                  <div key={category.id}>
                    <Button
                      variant="ghost"
                      className="w-full justify-between text-sm"
                      onClick={() => category.items.length > 0 && toggleCategory(category.id)}
                    >
                      <span>{category.name}</span>
                      {category.items.length > 0 && (
                        expandedCategories.has(category.id) 
                          ? <ChevronDown className="w-4 h-4" />
                          : <ChevronRight className="w-4 h-4" />
                      )}
                    </Button>
                    {expandedCategories.has(category.id) && category.items.length > 0 && (
                      <div className="ml-4 space-y-1">
                        {category.items.map(item => (
                          <Button
                            key={item.id}
                            variant="ghost"
                            className="w-full justify-start text-sm"
                          >
                            {item.name}
                          </Button>
                        ))}
                      </div>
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
                      onChange={(e) => searchDocuments(e.target.value)}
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
                              {'is_recent' in item && item.is_recent && (
                                <Badge variant="secondary" className="text-xs">Recente</Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {'industry' in item ? item.industry || "—" : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {'business_unit' in item ? item.business_unit || "—" : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {'modified_by' in item ? item.modified_by || "Sistema" : "Sistema"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {format(new Date(item.updated_at), "dd 'de' MMM, yyyy", { locale: ptBR })}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {format(new Date(item.created_at), "dd 'de' MMM, yyyy", { locale: ptBR })}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {item.type === 'file' && 'file_size' in item 
                              ? formatFileSize(item.file_size) 
                              : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {item.type === 'folder' 
                              ? "Pasta" 
                              : 'file_type' in item 
                                ? getFileTypeLabel(item.file_type) 
                                : "—"}
                          </TableCell>
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {item.type === 'file' && 'file_path' in item && (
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
      </div>

      {/* New Folder Dialog */}
      <Dialog open={newFolderDialogOpen} onOpenChange={setNewFolderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Pasta</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Input
              placeholder="Nome da pasta"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
            />
          </div>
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
            <AlertDialogTitle>Confirmar exclusão</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir "{itemToDelete?.name}"? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DocumentCenter;
