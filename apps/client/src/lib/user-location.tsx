import * as Location from 'expo-location';
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export interface UserCoordinates {
  lat: number;
  lng: number;
}

interface UserLocationContextValue {
  coords: UserCoordinates | null;
  radiusKm: number | null;
  loading: boolean;
  error: string | null;
  enableNearMe: () => Promise<void>;
  disableNearMe: () => void;
  setRadiusKm: (km: number | null) => void;
}

const UserLocationContext = createContext<UserLocationContextValue | null>(null);

export function UserLocationProvider({ children }: { children: React.ReactNode }) {
  const [coords, setCoords] = useState<UserCoordinates | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enableNearMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== Location.PermissionStatus.GRANTED) {
        setError('Location permission denied. Enable GPS access to sort rooms near you.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setCoords({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      });
      setRadiusKm(3);
    } catch {
      setError('Unable to fetch your current GPS location right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  const disableNearMe = useCallback(() => {
    setCoords(null);
    setRadiusKm(null);
    setError(null);
  }, []);

  const value = useMemo<UserLocationContextValue>(
    () => ({
      coords,
      radiusKm,
      loading,
      error,
      enableNearMe,
      disableNearMe,
      setRadiusKm,
    }),
    [coords, radiusKm, loading, error, enableNearMe, disableNearMe],
  );

  return <UserLocationContext.Provider value={value}>{children}</UserLocationContext.Provider>;
}

export function useUserLocation(): UserLocationContextValue {
  const ctx = useContext(UserLocationContext);
  if (!ctx) {
    throw new Error('useUserLocation must be used inside UserLocationProvider');
  }
  return ctx;
}
