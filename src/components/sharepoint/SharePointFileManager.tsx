import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HardDrive,
  Folder,
  FileText,
  Search,
  RefreshCw,
  Upload,
  FolderPlus,
  Trash2,
  Download,
  ChevronRight,
  Home,
  Loader2,
  CheckCircle,
  XCircle,
  ArrowLeft,
  File,
  Image,
  FileSpreadsheet,
  Presentation,
} from "lucide-react";
import { useSharePoint, type SharePointItem } from "@/hooks/useSharePoint";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

function getFileIcon(item: SharePointItem) {
  if (item.folder) return <Folder className="w-5 h-5 text-amber-500" />;
  const mime = item.file?.mimeType || "";
  const name = item.name.toLowerCase();
  if (mime.startsWith("image/")) return <Image className="w-5 h-5 text-emerald-500" />;
  if (mime.includes("spreadsheet") || name.endsWith(".xlsx") || name.endsWith(".csv"))
    return <FileSpreadsheet className="w-5 h-5 text-green-600" />;
  if (mime.includes("presentation") || name.endsWith(".pptx"))
    return <Presentation className="w-5 h-5 text-orange-500" />;
  if (mime.includes("pdf") || name.endsWith(".pdf"))
    return <FileText className="w-5 h-5 text-red-500" />;
  if (mime.includes("word") || name.endsWith(".docx") || name.endsWith(".doc"))
    return <FileText className="w-5 h-5 text-blue-500" />;
  return <File className="w-5 h-5 text-muted-foreground" />;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SharePointFileManager() {
  const sp = useSharePoint();
  const [newFolderName, setNewFolderName] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>([]);

  const handleNavigateToFolder = (item: SharePointItem) => {
    if (!item.folder) return;
    setFolderPath(prev => [...prev, { id: item.id, name: item.name }]);
    sp.navigateToFolder(item.id);
  };

  const handleGoBack = () => {
    const newPath = [...folderPath];
    newPath.pop();
    setFolderPath(newPath);
    const parentId = newPath.length > 0 ? newPath[newPath.length - 1].id : null;
    sp.navigateToFolder(parentId);
  };

  const handleGoToRoot = () => {
    setFolderPath([]);
    sp.navigateToFolder(null);
  };

  const handleGoToBreadcrumb = (index: number) => {
    const newPath = folderPath.slice(0, index + 1);
    setFolderPath(newPath);
    sp.navigateToFolder(newPath[newPath.length - 1].id);
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    await sp.createFolder(newFolderName.trim());
    setNewFolderName("");
    setShowNewFolder(false);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    await sp.uploadFile(file);
    setIsUploading(false);
    e.target.value = "";
  };

  const handleDownload = async (item: SharePointItem) => {
    const url = await sp.getDownloadUrl(item.id);
    if (url) {
      window.open(url, "_blank");
    }
  };

  // Sort: folders first, then by name
  const sortedItems = [...sp.items].sort((a, b) => {
    if (a.folder && !b.folder) return -1;
    if (!a.folder && b.folder) return 1;
    return a.name.localeCompare(b.name);
  });

  return (
    <Card className="border-border/60">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-primary" />
            SharePoint File Manager
          </CardTitle>
          <div className="flex items-center gap-2">
            {sp.isConnected ? (
              <Badge variant="outline" className="text-emerald-600 border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30">
                <CheckCircle className="w-3 h-3 mr-1" />
                Connected
              </Badge>
            ) : sp.error ? (
              <Badge variant="destructive">
                <XCircle className="w-3 h-3 mr-1" />
                Disconnected
              </Badge>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => sp.testConnection()}
              disabled={sp.isLoading}
              className="h-8 w-8"
              aria-label="Refresh connection"
            >
              <RefreshCw className={cn("w-4 h-4", sp.isLoading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Error message */}
        {sp.error && (
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm text-destructive">
            {sp.error}
          </div>
        )}

        {/* Connection loading */}
        {sp.isLoading && !sp.isConnected && !sp.error && (
          <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Connecting to SharePoint...</span>
          </div>
        )}

        {/* Connected content */}
        {sp.isConnected && (
          <>
            {/* Drive selector + Actions */}
            <div className="flex flex-col sm:flex-row gap-3">
              <Select
                value={sp.currentDriveId || ""}
                onValueChange={(val) => {
                  sp.changeDrive(val);
                  setFolderPath([]);
                }}
              >
                <SelectTrigger className="h-9 text-sm flex-1">
                  <SelectValue placeholder="Select a document library" />
                </SelectTrigger>
                <SelectContent>
                  {sp.drives.map((drive) => (
                    <SelectItem key={drive.id} value={drive.id}>
                      <span className="flex items-center gap-2">
                        <HardDrive className="w-3.5 h-3.5" />
                        {drive.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-xs"
                  onClick={() => setShowNewFolder(!showNewFolder)}
                >
                  <FolderPlus className="w-3.5 h-3.5 mr-1.5" />
                  New Folder
                </Button>
                <label>
                  <input
                    type="file"
                    className="sr-only"
                    onChange={handleUploadFile}
                    disabled={isUploading || !sp.currentDriveId}
                  />
                  <Button
                    variant="default"
                    size="sm"
                    className="h-9 text-xs"
                    disabled={isUploading || !sp.currentDriveId}
                    asChild
                  >
                    <span>
                      {isUploading ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 mr-1.5" />
                      )}
                      Upload
                    </span>
                  </Button>
                </label>
              </div>
            </div>

            {/* New Folder Input */}
            {showNewFolder && (
              <div className="flex gap-2">
                <Input
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name..."
                  className="h-9 text-sm"
                  onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                  autoFocus
                />
                <Button size="sm" className="h-9" onClick={handleCreateFolder} disabled={!newFolderName.trim()}>
                  Create
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-9"
                  onClick={() => {
                    setShowNewFolder(false);
                    setNewFolderName("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={sp.searchQuery}
                onChange={(e) => sp.setSearchQuery(e.target.value)}
                placeholder="Search files and folders..."
                className="h-9 text-sm pl-9"
              />
            </div>

            {/* Breadcrumb */}
            <div className="flex items-center gap-1 text-sm overflow-x-auto">
              <button
                onClick={handleGoToRoot}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-muted transition-colors text-muted-foreground hover:text-foreground shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                Root
              </button>
              {folderPath.map((folder, index) => (
                <span key={folder.id} className="flex items-center gap-1 shrink-0">
                  <ChevronRight className="w-3 h-3 text-muted-foreground" />
                  <button
                    onClick={() => handleGoToBreadcrumb(index)}
                    className={cn(
                      "px-2 py-1 rounded hover:bg-muted transition-colors truncate max-w-[150px]",
                      index === folderPath.length - 1
                        ? "text-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {folder.name}
                  </button>
                </span>
              ))}
            </div>

            <Separator />

            {/* File list */}
            <ScrollArea className="h-[420px]">
              {sp.isLoading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">Loading...</span>
                </div>
              ) : sortedItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Folder className="w-10 h-10 mb-3 opacity-40" />
                  <p className="text-sm font-medium">Empty folder</p>
                  <p className="text-xs mt-1">Upload files or create a new folder.</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {/* Back button when inside a folder */}
                  {folderPath.length > 0 && (
                    <button
                      onClick={handleGoBack}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted transition-colors group"
                    >
                      <ArrowLeft className="w-5 h-5 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground group-hover:text-foreground">
                        ..
                      </span>
                    </button>
                  )}

                  {sortedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-muted/60 transition-colors group"
                    >
                      {/* Icon + Name */}
                      <button
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                        onClick={() => {
                          if (item.folder) {
                            handleNavigateToFolder(item);
                          } else {
                            handleDownload(item);
                          }
                        }}
                      >
                        {getFileIcon(item)}
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {item.name}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {item.folder
                              ? `${item.folder.childCount} items`
                              : formatFileSize(item.size)}
                            {" · "}
                            {format(new Date(item.lastModifiedDateTime), "dd/MM/yyyy HH:mm")}
                          </p>
                        </div>
                      </button>

                      {/* Actions */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        {!item.folder && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => handleDownload(item)}
                            aria-label={`Download ${item.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Delete ${item.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete "{item.name}"?</AlertDialogTitle>
                              <AlertDialogDescription>
                                This action cannot be undone. The {item.folder ? "folder and all its contents" : "file"} will be permanently deleted from SharePoint.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                onClick={() => sp.deleteItem(item.id)}
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            {/* Footer stats */}
            <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
              <span>
                {sortedItems.filter((i) => i.folder).length} folders,{" "}
                {sortedItems.filter((i) => !i.folder).length} files
              </span>
              <span>
                {sp.drives.find((d) => d.id === sp.currentDriveId)?.name || "No library selected"}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
