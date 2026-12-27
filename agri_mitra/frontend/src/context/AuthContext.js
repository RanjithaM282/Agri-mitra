import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('agri_user') || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('agri_token');
    if (!token) {
      setLoading(false);
      return undefined;
    }
    api.get('/auth/me')
      .then((response) => {
        localStorage.setItem('agri_user', JSON.stringify(response.data.user));
        setUser(response.data.user);
      })
      .catch(() => {
        localStorage.removeItem('agri_token');
        localStorage.removeItem('agri_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
    return undefined;
  }, []);

  const value = useMemo(() => ({
    user,
    loading,
    isAuthenticated: Boolean(localStorage.getItem('agri_token')) && Boolean(user),
    async login(credentials) {
      const response = await api.post('/auth/login', credentials);
      localStorage.setItem('agri_token', response.data.token);
      localStorage.setItem('agri_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
      return response.data;
    },
    async register(details) {
      const response = await api.post('/auth/register', details);
      localStorage.setItem('agri_token', response.data.token);
      localStorage.setItem('agri_user', JSON.stringify(response.data.user));
      setUser(response.data.user);
      return response.data;
    },
    async logout() {
      try {
        if (localStorage.getItem('agri_token')) await api.post('/auth/logout');
      } finally {
        localStorage.removeItem('agri_token');
        localStorage.removeItem('agri_user');
        setUser(null);
      }
    }
  }), [loading, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
