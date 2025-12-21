import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

export interface DocumentFolder {
  id: string;
  name: string;
  parent_id: string | null;
  industry: string | null;
  business_unit: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentFile {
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
}

export interface SidebarCategory {
  id: string;
  name: string;
  items: { id: string; name: string }[];
  isExpanded?: boolean;
}

export function useDocumentCenter() {
  const { user } = useAuth();
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [files, setFiles] = useState<DocumentFile[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);

  const sidebarCategories: SidebarCategory[] = [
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
      items: [],
      isExpanded: false 
    },
    { 
      id: "center-excellence", 
      name: "Center Excellence", 
      items: [],
      isExpanded: false 
    },
  ];

  const fetchFolders = async () => {
    const { data, error } = await supabase
      .from('document_center_folders')
      .select('*')
      .order('name', { ascending: true });

    if (!error && data) {
      setFolders(data as DocumentFolder[]);
    }
  };

  const fetchFiles = async (folderId?: string | null) => {
    let query = supabase
      .from('document_center_files')
      .select('*')
      .order('updated_at', { ascending: false });

    if (folderId) {
      query = query.eq('folder_id', folderId);
    }

    const { data, error } = await query;

    if (!error && data) {
      setFiles(data as DocumentFile[]);
    }
  };

  const createFolder = async (name: string, parentId?: string | null) => {
    if (!user) return null;

    const { data, error } = await supabase
      .from('document_center_folders')
      .insert({
        name,
        parent_id: parentId || null,
        created_by: user.id
      })
      .select()
      .single();

    if (error) {
      toast.error("Erro ao criar pasta");
      return null;
    }

    toast.success("Pasta criada com sucesso!");
    await fetchFolders();
    return data as DocumentFolder;
  };

  const uploadFile = async (file: File, folderId?: string | null) => {
    if (!user) return null;

    const fileExt = file.name.split('.').pop();
    const filePath = `${user.id}/${Date.now()}_${file.name}`;

    // Upload to storage
    const { error: uploadError } = await supabase.storage
      .from('document-center')
      .upload(filePath, file);

    if (uploadError) {
      toast.error("Erro ao fazer upload do arquivo");
      return null;
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('document-center')
      .getPublicUrl(filePath);

    // Create file record
    const { data, error } = await supabase
      .from('document_center_files')
      .insert({
        name: file.name,
        folder_id: folderId || null,
        file_path: urlData.publicUrl,
        file_type: fileExt || 'unknown',
        file_size: file.size,
        modified_by: user.email || 'Unknown',
        is_recent: true
      })
      .select()
      .single();

    if (error) {
      toast.error("Erro ao salvar informações do arquivo");
      return null;
    }

    toast.success("Arquivo enviado com sucesso!");
    await fetchFiles(currentFolderId);
    return data as DocumentFile;
  };

  const deleteFile = async (fileId: string) => {
    const { error } = await supabase
      .from('document_center_files')
      .delete()
      .eq('id', fileId);

    if (error) {
      toast.error("Erro ao excluir arquivo");
      return false;
    }

    toast.success("Arquivo excluído com sucesso!");
    await fetchFiles(currentFolderId);
    return true;
  };

  const deleteFolder = async (folderId: string) => {
    const { error } = await supabase
      .from('document_center_folders')
      .delete()
      .eq('id', folderId);

    if (error) {
      toast.error("Erro ao excluir pasta");
      return false;
    }

    toast.success("Pasta excluída com sucesso!");
    await fetchFolders();
    return true;
  };

  const searchDocuments = (query: string) => {
    setSearchQuery(query);
  };

  const filteredItems = () => {
    const allItems = [
      ...folders.map(f => ({ ...f, type: 'folder' as const })),
      ...files.map(f => ({ ...f, type: 'file' as const }))
    ];

    if (!searchQuery) return allItems;

    return allItems.filter(item => 
      item.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  const downloadFile = (fileUrl: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      await Promise.all([fetchFolders(), fetchFiles()]);
      setIsLoading(false);
    };

    if (user) {
      loadData();
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchFiles(currentFolderId);
    }
  }, [currentFolderId, user]);

  return {
    folders,
    files,
    currentFolderId,
    setCurrentFolderId,
    searchQuery,
    searchDocuments,
    isLoading,
    sidebarCategories,
    selectedFilter,
    setSelectedFilter,
    createFolder,
    uploadFile,
    deleteFile,
    deleteFolder,
    downloadFile,
    filteredItems,
    refetch: async () => {
      await Promise.all([fetchFolders(), fetchFiles(currentFolderId)]);
    }
  };
}
