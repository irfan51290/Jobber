import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import type { User } from '../types';

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  setSession: (session: Session | null) => void;
  setUser: (user: User | null) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  loading: true,
  setSession: (session) => set({ session, loading: false }),
  setUser: (user) => set({ user }),
  clearSession: () => set({ session: null, user: null, loading: false }),
}));
