import { create } from 'zustand';
import type { User } from '../types';

type DraftProfile = Partial<User>;

interface ProfileState {
  profile: User | null;
  draft: DraftProfile | null;
  setProfile: (profile: User) => void;
  setDraft: (draft: DraftProfile) => void;
  mergeDraft: (fields: DraftProfile) => void;
  clearDraft: () => void;
}

export const useProfileStore = create<ProfileState>((set) => ({
  profile: null,
  draft: null,
  setProfile: (profile) => set({ profile }),
  setDraft: (draft) => set({ draft }),
  mergeDraft: (fields) =>
    set((state) => ({ draft: { ...state.draft, ...fields } })),
  clearDraft: () => set({ draft: null }),
}));
