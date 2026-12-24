import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const STORAGE_KEY = 'arena-auth';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      signedOut: false, // on purpose, as opposed to a login that ran out
      setAuth: ({ user, accessToken, refreshToken }) =>
        set({ user, accessToken, refreshToken, signedOut: false }),
      setUser: (user) => set({ user }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      clear: () => set({ user: null, accessToken: null, refreshToken: null }),
      signOut: () => set({ user: null, accessToken: null, refreshToken: null, signedOut: true }),
    }),
    { name: STORAGE_KEY, partialize: ({ user, accessToken, refreshToken }) => ({ user, accessToken, refreshToken }) }
  )
);

// Another tab logged in, logged out or renewed its tokens: follow it.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) useAuthStore.persist?.rehydrate();
});
