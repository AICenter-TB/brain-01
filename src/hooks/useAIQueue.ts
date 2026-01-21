import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSecureAuth } from './useSecureAuth';

interface QueueItem {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result?: any;
  error?: string;
}

interface UseAIQueueOptions {
  onComplete?: (result: any) => void;
  onError?: (error: string) => void;
  priority?: number; // 1 = urgent, 10 = low
  maxRetries?: number;
}

export function useAIQueue(options: UseAIQueueOptions = {}) {
  const { userId } = useSecureAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const [progress, setProgress] = useState<'waiting' | 'processing' | 'done' | 'error' | null>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const workerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pollCountRef = useRef(0);

  const { 
    onComplete, 
    onError, 
    priority = 5,
    maxRetries = 3 
  } = options;

  // Call worker to process queue
  const triggerWorker = useCallback(async () => {
    try {
      await supabase.functions.invoke('ai-queue-worker');
    } catch (err) {
      console.log('Worker trigger failed, will retry:', err);
    }
  }, []);

  // Start polling worker
  const startWorkerPolling = useCallback(() => {
    if (workerIntervalRef.current) return;
    
    pollCountRef.current = 0;
    
    // Trigger immediately
    triggerWorker();
    
    // Then every 3 seconds
    workerIntervalRef.current = setInterval(() => {
      pollCountRef.current++;
      
      // Stop after 60 polls (3 minutes max)
      if (pollCountRef.current > 60) {
        stopWorkerPolling();
        return;
      }
      
      triggerWorker();
    }, 3000);
  }, [triggerWorker]);

  const stopWorkerPolling = useCallback(() => {
    if (workerIntervalRef.current) {
      clearInterval(workerIntervalRef.current);
      workerIntervalRef.current = null;
    }
  }, []);

  // Subscribe to queue item changes via Realtime
  useEffect(() => {
    if (!currentItemId) return;

    const channel = supabase
      .channel(`queue-${currentItemId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'ai_request_queue',
          filter: `id=eq.${currentItemId}`,
        },
        (payload) => {
          const item = payload.new as QueueItem;
          
          if (item.status === 'processing') {
            setProgress('processing');
          } else if (item.status === 'completed') {
            setProgress('done');
            setResult(item.result);
            setIsLoading(false);
            stopWorkerPolling();
            onComplete?.(item.result);
          } else if (item.status === 'failed') {
            setProgress('error');
            setError(item.error || 'An error occurred');
            setIsLoading(false);
            stopWorkerPolling();
            onError?.(item.error || 'An error occurred');
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentItemId, onComplete, onError, stopWorkerPolling]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopWorkerPolling();
    };
  }, [stopWorkerPolling]);

  // Enqueue a request
  const enqueue = useCallback(async (
    functionName: string,
    functionType: string,
    payload: Record<string, any>
  ): Promise<string | null> => {
    if (!userId) {
      setError('User not authenticated');
      return null;
    }

    setIsLoading(true);
    setProgress('waiting');
    setResult(null);
    setError(null);

    try {
      const { data, error: insertError } = await supabase
        .from('ai_request_queue')
        .insert({
          user_id: userId,
          function_name: functionName,
          function_type: functionType,
          payload,
          priority,
          max_attempts: maxRetries,
          status: 'pending',
        })
        .select('id')
        .single();

      if (insertError) {
        throw new Error(insertError.message);
      }

      setCurrentItemId(data.id);
      
      // Start worker polling
      startWorkerPolling();

      return data.id;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to enqueue request';
      setError(errorMessage);
      setIsLoading(false);
      setProgress('error');
      onError?.(errorMessage);
      return null;
    }
  }, [userId, priority, maxRetries, startWorkerPolling, onError]);

  // Get user-friendly status message
  const getStatusMessage = useCallback(() => {
    switch (progress) {
      case 'waiting':
        return 'Preparing your request...';
      case 'processing':
        return 'Processing...';
      case 'done':
        return 'Complete!';
      case 'error':
        return error || 'An error occurred';
      default:
        return '';
    }
  }, [progress, error]);

  // Reset state
  const reset = useCallback(() => {
    setIsLoading(false);
    setCurrentItemId(null);
    setProgress(null);
    setResult(null);
    setError(null);
    stopWorkerPolling();
  }, [stopWorkerPolling]);

  return {
    enqueue,
    isLoading,
    progress,
    result,
    error,
    statusMessage: getStatusMessage(),
    reset,
    currentItemId,
  };
}
