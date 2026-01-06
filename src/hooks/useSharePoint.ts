import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface SharePointDrive {
  id: string;
  name: string;
  driveType: string;
  webUrl: string;
}

export interface SharePointItem {
  id: string;
  name: string;
  webUrl: string;
  createdDateTime: string;
  lastModifiedDateTime: string;
  size?: number;
  folder?: { childCount: number };
  file?: { mimeType: string };
  createdBy?: { user?: { displayName: string } };
  lastModifiedBy?: { user?: { displayName: string } };
  parentReference?: { driveId: string; id: string };
}

export function useSharePoint() {
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [drives, setDrives] = useState<SharePointDrive[]>([]);
  const [currentDriveId, setCurrentDriveId] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [items, setItems] = useState<SharePointItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  const callSharePointApi = async (action: string, params: Record<string, unknown> = {}) => {
    const { data, error } = await supabase.functions.invoke('sharepoint-api', {
      body: { action, ...params }
    });

    if (error) {
      console.error('SharePoint API error:', error);
      throw new Error(error.message || 'Failed to call SharePoint API');
    }

    if (data?.error) {
      console.error('SharePoint API returned error:', data.error);
      throw new Error(data.error);
    }

    return data;
  };

  const testConnection = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const result = await callSharePointApi('test-connection');
      setIsConnected(true);
      setDrives(result.drives || []);
      
      // Auto-select first drive if available
      if (result.drives?.length > 0 && !currentDriveId) {
        setCurrentDriveId(result.drives[0].id);
      }
      
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection failed';
      setError(message);
      setIsConnected(false);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [currentDriveId]);

  const listItems = useCallback(async (driveId: string, folderId?: string | null) => {
    setIsLoading(true);
    
    try {
      const result = await callSharePointApi('list-items', { 
        driveId, 
        folderId: folderId || undefined 
      });
      setItems(result || []);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to list items';
      toast.error(message);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, []);

  const searchItems = useCallback(async (query: string) => {
    if (!currentDriveId || !query.trim()) {
      return;
    }

    setIsLoading(true);
    
    try {
      const result = await callSharePointApi('search', { 
        driveId: currentDriveId, 
        query 
      });
      setItems(result || []);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Search failed';
      toast.error(message);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [currentDriveId]);

  const createFolder = useCallback(async (folderName: string) => {
    if (!currentDriveId) {
      toast.error('No drive selected');
      return null;
    }

    try {
      const result = await callSharePointApi('create-folder', { 
        driveId: currentDriveId, 
        folderName,
        parentId: currentFolderId || undefined
      });
      
      toast.success('Folder created successfully');
      
      // Refresh the list
      await listItems(currentDriveId, currentFolderId);
      
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create folder';
      toast.error(message);
      return null;
    }
  }, [currentDriveId, currentFolderId, listItems]);

  const uploadFile = useCallback(async (file: File, driveIdOverride?: string) => {
    const driveToUse = driveIdOverride || currentDriveId;
    
    console.log('Upload attempt - driveId:', driveToUse, 'isConnected:', isConnected, 'file:', file.name);
    
    if (!driveToUse) {
      toast.error('No document library selected. Please select a library first.');
      console.error('Upload failed: No driveId available');
      return null;
    }

    if (!isConnected) {
      toast.error('Not connected to SharePoint. Please retry connection.');
      console.error('Upload failed: Not connected');
      return null;
    }

    try {
      // Check file size - max 4MB for simple upload
      if (file.size > 4 * 1024 * 1024) {
        toast.error('File too large. Maximum size is 4MB.');
        return null;
      }

      // Convert file to base64
      const arrayBuffer = await file.arrayBuffer();
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce((data, byte) => data + String.fromCharCode(byte), '')
      );

      console.log('Uploading file:', file.name, 'to drive:', driveToUse, 'folder:', currentFolderId);

      const result = await callSharePointApi('upload-file', { 
        driveId: driveToUse, 
        fileName: file.name,
        fileContent: base64,
        parentId: currentFolderId || undefined
      });
      
      toast.success('File uploaded successfully');
      
      // Refresh the list
      await listItems(driveToUse, currentFolderId);
      
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to upload file';
      console.error('Upload error:', err);
      toast.error(message);
      return null;
    }
  }, [currentDriveId, currentFolderId, isConnected, listItems]);

  const deleteItem = useCallback(async (itemId: string) => {
    if (!currentDriveId) {
      toast.error('No drive selected');
      return false;
    }

    try {
      await callSharePointApi('delete-item', { 
        driveId: currentDriveId, 
        itemId 
      });
      
      toast.success('Item deleted successfully');
      
      // Refresh the list
      await listItems(currentDriveId, currentFolderId);
      
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete item';
      toast.error(message);
      return false;
    }
  }, [currentDriveId, currentFolderId, listItems]);

  const getDownloadUrl = useCallback(async (itemId: string): Promise<string | null> => {
    if (!currentDriveId) {
      toast.error('No drive selected');
      return null;
    }

    try {
      const result = await callSharePointApi('get-download-url', { 
        driveId: currentDriveId, 
        itemId 
      });
      
      return result.downloadUrl;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to get download URL';
      toast.error(message);
      return null;
    }
  }, [currentDriveId]);

  const navigateToFolder = useCallback((folderId: string | null) => {
    setCurrentFolderId(folderId);
    setSearchQuery("");
  }, []);

  const changeDrive = useCallback((driveId: string) => {
    setCurrentDriveId(driveId);
    setCurrentFolderId(null);
    setSearchQuery("");
  }, []);

  // Initial connection test
  useEffect(() => {
    testConnection();
  }, []);

  // Load items when drive or folder changes
  useEffect(() => {
    if (currentDriveId && isConnected) {
      listItems(currentDriveId, currentFolderId);
    }
  }, [currentDriveId, currentFolderId, isConnected, listItems]);

  // Search when query changes
  useEffect(() => {
    if (searchQuery.trim()) {
      const debounce = setTimeout(() => {
        searchItems(searchQuery);
      }, 500);
      return () => clearTimeout(debounce);
    } else if (currentDriveId && isConnected) {
      listItems(currentDriveId, currentFolderId);
    }
  }, [searchQuery, currentDriveId, currentFolderId, isConnected, searchItems, listItems]);

  return {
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
    listItems,
    searchItems,
    createFolder,
    uploadFile,
    deleteItem,
    getDownloadUrl,
    navigateToFolder,
    changeDrive,
    refetch: () => listItems(currentDriveId!, currentFolderId),
  };
}
