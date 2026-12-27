import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';

const FarmContext = createContext(null);
const STORAGE_KEY = 'agri_active_farm';

function readStoredFarm() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function FarmProvider({ children }) {
  const { user } = useAuth();
  const [availableFarms, setAvailableFarms] = useState([]);
  const [activeFarm, setActiveFarm] = useState(readStoredFarm);
  const [loading, setLoading] = useState(true);

  // Synchronize stored farm in storage
  const persistActive = useCallback((farm) => {
    if (!farm || !farm.id) return;
    try {
      const payload = JSON.stringify(farm);
      sessionStorage.setItem(STORAGE_KEY, payload);
      localStorage.setItem(STORAGE_KEY, payload);
    } catch {
      // storage unavailable
    }
  }, []);

  // Fetch all user farms & resolve active farm
  const refreshFarms = useCallback(async () => {
    const token = localStorage.getItem('agri_token');
    if (!token) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/farms');
      const list = res.data || [];
      setAvailableFarms(list);

      if (list.length > 0) {
        // Priority 1: Farm marked is_active === true from backend
        let chosen = list.find((f) => f.is_active === true);

        // Priority 2: Stored active farm in session/local storage if still in list
        const stored = readStoredFarm();
        if (!chosen && stored?.id) {
          chosen = list.find((f) => String(f.id) === String(stored.id));
        }

        // Priority 3: First available farm
        if (!chosen) {
          chosen = list[0];
        }

        setActiveFarm(chosen);
        persistActive(chosen);
      } else {
        setActiveFarm(null);
        sessionStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (err) {
      // Keep existing active farm if offline
    } finally {
      setLoading(false);
    }
  }, [persistActive]);

  useEffect(() => {
    refreshFarms();
  }, [user?.id, refreshFarms]);

  // Activate a farm explicitly
  const selectActiveFarm = useCallback(async (farmOrId) => {
    const farmId = typeof farmOrId === 'object' ? farmOrId.id : farmOrId;
    if (!farmId) return;

    // Optimistically update active farm locally
    const target = availableFarms.find((f) => String(f.id) === String(farmId));
    if (target) {
      const updated = { ...target, is_active: true };
      setActiveFarm(updated);
      persistActive(updated);
      setAvailableFarms((prev) =>
        prev.map((f) => ({
          ...f,
          is_active: String(f.id) === String(farmId),
        }))
      );
    }

    // Persist activation to backend
    try {
      const res = await api.post(`/farms/${farmId}/activate`);
      if (res.data?.active_farm) {
        setActiveFarm(res.data.active_farm);
        persistActive(res.data.active_farm);
      }
    } catch (err) {
      // Keep optimistic selection
    }
  }, [availableFarms, persistActive]);

  const updateActiveFarm = useCallback((updatedFields) => {
    setActiveFarm((prev) => {
      if (!prev) return updatedFields;
      const merged = { ...prev, ...updatedFields };
      persistActive(merged);
      return merged;
    });
    setAvailableFarms((prev) =>
      prev.map((f) => (String(f.id) === String(activeFarm?.id) ? { ...f, ...updatedFields } : f))
    );
  }, [activeFarm?.id, persistActive]);

  const clearSelectedFarm = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    setActiveFarm(null);
  }, []);

  return (
    <FarmContext.Provider
      value={{
        activeFarm,
        activeFarmId: activeFarm?.id || null,
        availableFarms,
        loading,
        selectActiveFarm,
        selectFarm: selectActiveFarm, // backwards compatible alias
        selectedFarm: activeFarm,     // backwards compatible alias
        refreshFarms,
        updateActiveFarm,
        clearSelectedFarm,
      }}
    >
      {children}
    </FarmContext.Provider>
  );
}

const defaultFarmContext = {
  activeFarm: null,
  activeFarmId: null,
  availableFarms: [],
  loading: false,
  selectActiveFarm: () => {},
  selectFarm: () => {},
  selectedFarm: null,
  refreshFarms: () => {},
  updateActiveFarm: () => {},
  clearSelectedFarm: () => {},
};

export function useFarm() {
  const context = useContext(FarmContext);
  return context || defaultFarmContext;
}