import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { fetchApiHealth } from './listings';

export type ApiConnectionState = 'connecting' | 'online' | 'offline';

interface ApiHealthContextValue {
  apiStatus: ApiConnectionState;
  setApiStatus: (status: ApiConnectionState) => void;
  markOnline: () => void;
  markOfflineIfNotOnline: () => void;
}

const ApiHealthContext = createContext<ApiHealthContextValue | null>(null);

export function ApiHealthProvider({ children }: { children: ReactNode }) {
  const [apiStatus, setApiStatus] = useState<ApiConnectionState>('connecting');

  useEffect(() => {
    const controller = new AbortController();
    void fetchApiHealth(controller.signal).then((healthy) => {
      if (controller.signal.aborted) return;
      setApiStatus((prev) => {
        if (healthy || prev === 'online') return 'online';
        return 'offline';
      });
    });
    return () => {
      controller.abort();
    };
  }, []);

  const markOnline = useCallback(() => {
    setApiStatus('online');
  }, []);

  const markOfflineIfNotOnline = useCallback(() => {
    setApiStatus((prev) => (prev === 'online' ? 'online' : 'offline'));
  }, []);

  return (
    <ApiHealthContext.Provider
      value={{ apiStatus, setApiStatus, markOnline, markOfflineIfNotOnline }}>
      {children}
    </ApiHealthContext.Provider>
  );
}

export function useApiHealth(): ApiHealthContextValue {
  const ctx = useContext(ApiHealthContext);
  if (!ctx) {
    throw new Error('useApiHealth must be used inside <ApiHealthProvider>');
  }
  return ctx;
}
