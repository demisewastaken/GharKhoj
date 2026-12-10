import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { fetchApiHealth } from './listings';

export type ApiWakeupState = 'checking' | 'waking' | 'online' | 'offline';
export type ApiConnectionState = 'connecting' | 'online' | 'offline';

const WARM_GRACE_MS = 900;
const PING_TIMEOUT_MS = 8000;
const POLL_RETRY_DELAY_MS = 2500;
const MAX_WAKEUP_SECONDS = 75;

interface ApiHealthContextValue {
  status: ApiWakeupState;
  apiStatus: ApiConnectionState;
  elapsedSeconds: number;
  attemptCount: number;
  dismissedWakeup: boolean;
  retryNow: () => void;
  dismissWakeup: () => void;
  setApiStatus: (status: ApiConnectionState) => void;
  markOnline: () => void;
  markOfflineIfNotOnline: () => void;
}

const ApiHealthContext = createContext<ApiHealthContextValue | null>(null);

export function ApiHealthProvider({ children }: { children: ReactNode }) {
  const [status, setStatusState] = useState<ApiWakeupState>('checking');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [dismissedWakeup, setDismissedWakeup] = useState(false);
  const [pollCycle, setPollCycle] = useState(0);

  const statusRef = useRef<ApiWakeupState>('checking');
  const setWakeStatus = useCallback((next: ApiWakeupState) => {
    statusRef.current = next;
    setStatusState(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let activePingController: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimeout: ReturnType<typeof setTimeout> | null = null;

    const startedAt = Date.now();
    const initialCycleState: ApiWakeupState = pollCycle === 0 ? 'checking' : 'waking';
    setWakeStatus(initialCycleState);
    setElapsedSeconds(0);
    setAttemptCount(0);

    const isSettled = () =>
      statusRef.current === 'online' || statusRef.current === 'offline';

    const clearAllTimers = () => {
      if (graceTimer) {
        clearTimeout(graceTimer);
        graceTimer = null;
      }
      if (elapsedTimer) {
        clearInterval(elapsedTimer);
        elapsedTimer = null;
      }
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (pingTimeout) {
        clearTimeout(pingTimeout);
        pingTimeout = null;
      }
      if (activePingController) {
        activePingController.abort();
        activePingController = null;
      }
    };

    // Only transition from 'checking' -> 'waking' after 900ms so warm responses have zero flicker.
    let graceTimer: ReturnType<typeof setTimeout> | null =
      pollCycle === 0
        ? setTimeout(() => {
            if (!cancelled && statusRef.current === 'checking') {
              setWakeStatus('waking');
            }
          }, WARM_GRACE_MS)
        : null;

    let elapsedTimer: ReturnType<typeof setInterval> | null = setInterval(() => {
      if (cancelled || statusRef.current === 'online' || statusRef.current === 'offline') {
        return;
      }
      const nextElapsed = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
      setElapsedSeconds(nextElapsed);
      if (nextElapsed >= MAX_WAKEUP_SECONDS) {
        setWakeStatus('offline');
        clearAllTimers();
      }
    }, 1000);

    async function runHealthPing() {
      if (cancelled || isSettled()) {
        return;
      }

      const elapsedSoFar = Math.floor((Date.now() - startedAt) / 1000);
      if (elapsedSoFar >= MAX_WAKEUP_SECONDS) {
        setElapsedSeconds(MAX_WAKEUP_SECONDS);
        setWakeStatus('offline');
        clearAllTimers();
        return;
      }

      setAttemptCount((prev) => prev + 1);
      const controller = new AbortController();
      activePingController = controller;
      pingTimeout = setTimeout(() => {
        controller.abort();
      }, PING_TIMEOUT_MS);

      let healthy = false;
      try {
        healthy = await fetchApiHealth(controller.signal, {
          maxAttempts: 1,
          timeoutMs: PING_TIMEOUT_MS,
        });
      } finally {
        if (pingTimeout) {
          clearTimeout(pingTimeout);
          pingTimeout = null;
        }
        if (activePingController === controller) {
          activePingController = null;
        }
      }

      if (cancelled || isSettled()) {
        return;
      }

      if (healthy) {
        setWakeStatus('online');
        clearAllTimers();
        return;
      }

      const afterPingElapsed = Math.floor((Date.now() - startedAt) / 1000);
      if (afterPingElapsed >= MAX_WAKEUP_SECONDS) {
        setElapsedSeconds(MAX_WAKEUP_SECONDS);
        setWakeStatus('offline');
        clearAllTimers();
        return;
      }

      retryTimer = setTimeout(() => {
        void runHealthPing();
      }, POLL_RETRY_DELAY_MS);
    }

    void runHealthPing();

    return () => {
      cancelled = true;
      clearAllTimers();
    };
  }, [pollCycle, setWakeStatus]);

  const retryNow = useCallback(() => {
    setDismissedWakeup(false);
    setElapsedSeconds(0);
    setAttemptCount(0);
    setPollCycle((prev) => prev + 1);
  }, []);

  const dismissWakeup = useCallback(() => {
    setDismissedWakeup(true);
  }, []);

  const markOnline = useCallback(() => {
    setWakeStatus('online');
  }, [setWakeStatus]);

  const markOfflineIfNotOnline = useCallback(() => {
    // Preserve active cold-start polling until the 75s wake-up window settles.
    if (statusRef.current === 'checking' || statusRef.current === 'waking' || statusRef.current === 'online') {
      return;
    }
    setWakeStatus('offline');
  }, [setWakeStatus]);

  const setApiStatus = useCallback(
    (next: ApiConnectionState) => {
      if (next === 'online') {
        setWakeStatus('online');
      } else if (next === 'offline') {
        setWakeStatus('offline');
      } else {
        setWakeStatus('waking');
      }
    },
    [setWakeStatus],
  );

  const apiStatus: ApiConnectionState =
    status === 'online' ? 'online' : status === 'offline' ? 'offline' : 'connecting';

  const value = useMemo<ApiHealthContextValue>(
    () => ({
      status,
      apiStatus,
      elapsedSeconds,
      attemptCount,
      dismissedWakeup,
      retryNow,
      dismissWakeup,
      setApiStatus,
      markOnline,
      markOfflineIfNotOnline,
    }),
    [
      status,
      apiStatus,
      elapsedSeconds,
      attemptCount,
      dismissedWakeup,
      retryNow,
      dismissWakeup,
      setApiStatus,
      markOnline,
      markOfflineIfNotOnline,
    ],
  );

  return <ApiHealthContext.Provider value={value}>{children}</ApiHealthContext.Provider>;
}

export function useApiHealth(): ApiHealthContextValue {
  const ctx = useContext(ApiHealthContext);
  if (!ctx) {
    throw new Error('useApiHealth must be used inside <ApiHealthProvider>');
  }
  return ctx;
}
