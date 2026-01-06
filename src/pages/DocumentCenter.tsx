import { useState, useRef } from "react";
import { 
  Search, 
  FolderPlus, 
  Upload, 
  ChevronRight, 
  ChevronDown,
  Folder,
  FileText,
  Download,
  Trash2,
  MoreHorizontal,
  ArrowLeft,
  RefreshCw,
  AlertCircle,
  HardDrive,
  CheckCircle2
} from "lucide-react";
import { useNavigate } from "react-router-dom";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { toast } from "sonner";
import { useSharePoint, SharePointItem } from "@/hooks/useSharePoint";
import { Skeleton } from "@/components/ui/skeleton";

const DocumentCenter = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const {
    isLoading,
    isConnected,
    error,
    drives,
    currentDriveId,
    currentFolderId,
    items,
    searchQuery,
    setSearchQuery,
    testConnection,
    createFolder,
    uploadFile,
    deleteItem,
    getDownloadUrl,
    navigateToFolder,
    changeDrive,
    refetch
  } = useSharePoint();

  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; name: string } | null>(null);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    
    await createFolder(newFolderName);
    setNewFolderName("");
    setNewFolderDialogOpen(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    console.log('handleFileUpload - isConnected:', isConnected, 'currentDriveId:', currentDriveId);

    if (!isConnected) {
      toast.error('Please connect to SharePoint first.');
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (!currentDriveId) {
      toast.error('Please select a document library first.');
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setIsUploading(true);
    
    for (const file of Array.from(uploadedFiles)) {
      // Pass the driveId explicitly to avoid stale closure issues
      await uploadFile(file, currentDriveId);
    }
    
    setIsUploading(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;

    await deleteItem(itemToDelete.id);
    setDeleteDialogOpen(false);
    setItemToDelete(null);
  };

  const handleDownload = async (item: SharePointItem) => {
    const downloadUrl = await getDownloadUrl(item.id);
    if (downloadUrl) {
      window.open(downloadUrl, '_blank');
      toast.success("Download started!");
    }
  };

  const handleFolderClick = (item: SharePointItem) => {
    if (item.folder) {
      setFolderPath(prev => [...prev, { id: item.id, name: item.name }]);
      navigateToFolder(item.id);
    }
  };

  const handleNavigateBack = () => {
    if (folderPath.length > 0) {
      const newPath = [...folderPath];
      newPath.pop();
      setFolderPath(newPath);
      const parentId = newPath.length > 0 ? newPath[newPath.length - 1].id : null;
      navigateToFolder(parentId);
    } else {
      navigateToFolder(null);
    }
  };

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      // Root - go to drive root
      setFolderPath([]);
      navigateToFolder(null);
    } else {
      // Navigate to specific folder in path
      const newPath = folderPath.slice(0, index + 1);
      setFolderPath(newPath);
      navigateToFolder(newPath[newPath.length - 1].id);
    }
  };

  const formatFileSize = (bytes: number | undefined) => {
    if (!bytes) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileTypeFromName = (name: string): string => {
    const ext = name.split('.').pop()?.toLowerCase() || '';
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
      gif: "Image",
      txt: "Text",
      csv: "CSV",
    };
    return typeMap[ext] || ext.toUpperCase() || "File";
  };

  const currentDrive = drives.find(d => d.id === currentDriveId);

  // Connection error state
  if (error && !isConnected) {
    return (
      <div className="flex-1 flex flex-col">
        <div className="p-6 border-b border-border">
          <PageBreadcrumb items={[{ label: "Central de Documentos", href: "/document-center" }]} />
          <h1 className="text-3xl font-bold text-foreground mt-4">Central de Documentos</h1>
        </div>
        
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center max-w-md">
            <AlertCircle className="w-16 h-16 text-destructive mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Connection Failed</h2>
            <p className="text-muted-foreground mb-4">{error}</p>
            <Button onClick={testConnection} disabled={isLoading}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Retry Connection
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      {/* Page Header */}
      <div className="p-4 md:p-6 border-b border-border flex-shrink-0">
        <div className="flex flex-col gap-3 mb-4">
          {/* Page Breadcrumb */}
          <PageBreadcrumb items={[{ label: "Central de Documentos", href: "/document-center" }]} />
          
          {/* Folder Navigation Bar */}
          {currentDriveId && (
            <div className="flex items-center gap-2 p-3 bg-muted/50 rounded-lg border border-border">
              {/* Back Button - Always visible when in subfolder */}
              <Button 
                variant="outline" 
                size="sm" 
                onClick={handleNavigateBack} 
                disabled={folderPath.length === 0}
                className="shrink-0 gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </Button>

              {/* Folder Breadcrumbs */}
              <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
                {/* Root / Drive */}
                <Button
                  variant="ghost"
                  size="sm"
                  className="shrink-0 gap-1 text-sm font-medium"
                  onClick={() => handleBreadcrumbClick(-1)}
                >
                  <HardDrive className="w-4 h-4" />
                  <span className="hidden sm:inline">{currentDrive?.name || "Root"}</span>
                </Button>

                {/* Folder path */}
                {folderPath.map((folder, index) => (
                  <div key={folder.id} className="flex items-center shrink-0">
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    <Button
                      variant={index === folderPath.length - 1 ? "secondary" : "ghost"}
                      size="sm"
                      className="shrink-0 gap-1 text-sm"
                      onClick={() => handleBreadcrumbClick(index)}
                    >
                      <Folder className="w-4 h-4" />
                      <span className="max-w-[100px] truncate">{folder.name}</span>
                    </Button>
                  </div>
                ))}
              </div>

              {/* Connection Status */}
              <div className="shrink-0 hidden sm:flex items-center gap-2">
                {isConnected && (
                  <Badge variant="outline" className="text-green-600 border-green-600 whitespace-nowrap text-xs">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                )}
                <Button variant="ghost" size="sm" onClick={testConnection} disabled={isLoading}>
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </div>
          )}

          {/* Show status when no drive selected */}
          {!currentDriveId && (
            <div className="flex items-center justify-end gap-2">
              {isConnected && (
                <Badge variant="outline" className="text-green-600 border-green-600 whitespace-nowrap text-xs sm:text-sm">
                  <CheckCircle2 className="w-3 h-3 mr-1" />
                  <span className="hidden sm:inline">SharePoint Connected</span>
                  <span className="sm:hidden">Connected</span>
                </Badge>
              )}
              <Button variant="ghost" size="sm" onClick={testConnection} disabled={isLoading}>
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          )}
        </div>

        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Central de Documentos</h1>
        <p className="text-muted-foreground mt-1 text-sm md:text-base">Acesse documentos do SharePoint da empresa</p>
      </div>

      {/* Content Area */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Drives Sidebar */}
        <div className="md:w-64 border-b md:border-b-0 md:border-r border-border bg-muted/30 shrink-0">
          <div className="p-4">
            <h3 className="text-sm font-semibold text-muted-foreground mb-3">DOCUMENT LIBRARIES</h3>
            <ScrollArea className="h-auto max-h-32 md:max-h-none md:h-[calc(100vh-280px)]">
              <div className="flex md:flex-col gap-1 md:space-y-1 overflow-x-auto md:overflow-x-visible pb-2 md:pb-0">
                {drives.map((drive) => (
                  <Button
                    key={drive.id}
                    variant={currentDriveId === drive.id ? "secondary" : "ghost"}
                    className="justify-start text-sm h-9 shrink-0 md:w-full"
                    onClick={() => {
                      changeDrive(drive.id);
                      setFolderPath([]);
                    }}
                  >
                    <HardDrive className="w-4 h-4 mr-2 shrink-0" />
                    <span className="truncate">{drive.name}</span>
                  </Button>
                ))}
                
                {drives.length === 0 && !isLoading && (
                  <p className="text-sm text-muted-foreground px-2">No libraries found</p>
                )}
                
                {isLoading && drives.length === 0 && (
                  <div className="flex md:flex-col gap-2 md:space-y-2">
                    <Skeleton className="h-9 w-24 md:w-full shrink-0" />
                    <Skeleton className="h-9 w-24 md:w-full shrink-0" />
                    <Skeleton className="h-9 w-24 md:w-full shrink-0" />
                  </div>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Documents Table */}
        <div className="flex-1 p-4 md:p-6 min-w-0 overflow-hidden">
          <div className="bg-card rounded-lg border border-border h-full flex flex-col overflow-hidden">
            {/* Table Header */}
            <div className="p-3 md:p-4 border-b border-border shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <h2 className="text-base md:text-lg font-semibold truncate">
                    {currentDrive?.name || "Select a Library"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {items.length} items
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => setNewFolderDialogOpen(true)}
                    disabled={!currentDriveId}
                    className="whitespace-nowrap"
                  >
                    <FolderPlus className="w-4 h-4 sm:mr-2" />
                    <span className="hidden sm:inline">New Folder</span>
                  </Button>
                  <Button 
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={!currentDriveId || isUploading}
                    className="whitespace-nowrap"
                  >
                    <Upload className={`w-4 h-4 sm:mr-2 ${isUploading ? 'animate-pulse' : ''}`} />
                    <span className="hidden sm:inline">{isUploading ? 'Uploading...' : 'Upload'}</span>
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

              {/* Search */}
              <div className="relative w-full sm:max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input 
                  placeholder="Search documents..."
                  className="pl-9"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto min-h-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[200px]">Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                    <TableHead className="hidden md:table-cell">Modified</TableHead>
                    <TableHead className="hidden lg:table-cell">Modified By</TableHead>
                    <TableHead className="hidden sm:table-cell">Size</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                        <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                        <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                        <TableCell><Skeleton className="h-5 w-8" /></TableCell>
                      </TableRow>
                    ))
                  ) : items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12">
                        <div className="flex flex-col items-center text-muted-foreground">
                          <Folder className="w-12 h-12 mb-2 opacity-50" />
                          <p>No files or folders found</p>
                          {currentDriveId && (
                            <p className="text-sm">Upload files or create a new folder to get started</p>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    items.map((item) => (
                      <TableRow 
                        key={item.id} 
                        className={item.folder ? "cursor-pointer hover:bg-muted/50" : ""}
                        onClick={() => item.folder && handleFolderClick(item)}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2 min-w-0">
                            {item.folder ? (
                              <Folder className="w-5 h-5 text-blue-500 shrink-0" />
                            ) : (
                              <FileText className="w-5 h-5 text-muted-foreground shrink-0" />
                            )}
                            <span className="font-medium truncate">{item.name}</span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <Badge variant="secondary">
                            {item.folder ? "Folder" : getFileTypeFromName(item.name)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-muted-foreground whitespace-nowrap">
                          {format(new Date(item.lastModifiedDateTime), "dd MMM yyyy", { locale: ptBR })}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell text-muted-foreground">
                          <span className="truncate block max-w-[120px]">
                            {item.lastModifiedBy?.user?.displayName || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-muted-foreground whitespace-nowrap">
                          {item.folder ? `${item.folder.childCount} items` : formatFileSize(item.size)}
                        </TableCell>
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {!item.folder && (
                                <DropdownMenuItem onClick={() => handleDownload(item)}>
                                  <Download className="w-4 h-4 mr-2" />
                                  Download
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => {
                                  setItemToDelete({ id: item.id, name: item.name });
                                  setDeleteDialogOpen(true);
                                }}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>

      {/* New Folder Dialog */}
      <Dialog open={newFolderDialogOpen} onOpenChange={setNewFolderDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Folder</DialogTitle>
            <DialogDescription>
              Enter the name for your new folder
            </DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Folder name"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewFolderDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateFolder} disabled={!newFolderName.trim()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{itemToDelete?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default DocumentCenter;
