import { create } from 'zustand';
import { api, ApiError, type AuthResponse } from '../api/client';
import { tokenStore } from '../api/tokens';
import { db } from '../cache/db';
import { unregisterForPush } from '../push';
import { useDietProfile } from './diet';
import { useSettings } from './settings';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

interface AuthState {
  status: 'unknown' | 'authenticated' | 'unauthenticated';
  user: AuthUser | null;
  // true right after a fresh sign-up so the gate can route into onboarding
  justRegistered: boolean;
  clearOnboarding: () => void;
  init: () => Promise<void>;
  register: (args: {
    email: string;
    password: string;
    consents: Array<{ kind: 'gdpr' | 'health_data' | 'location_bg' | 'share'; version: string }>;
  }) => Promise<void>;
  login: (args: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

function applyAuthResponse(res: AuthResponse, set: (s: Partial<AuthState>) => void) {
  return tokenStore
    .setTokens(res.access_token, res.refresh_token)
    .then(() => set({ status: 'authenticated', user: res.user }));
}

export const useAuth = create<AuthState>((set) => ({
  status: 'unknown',
  user: null,
  justRegistered: false,
  clearOnboarding() {
    set({ justRegistered: false });
  },
  async init() {
    const access = await tokenStore.getAccess();
    if (!access) {
      set({ status: 'unauthenticated', user: null });
      return;
    }
    try {
      const me = await api.me();
      set({ status: 'authenticated', user: me.user });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await tokenStore.clear();
      }
      set({ status: 'unauthenticated', user: null });
    }
  },
  async register(args) {
    const res = await api.register(args);
    // set status + justRegistered in ONE update
    // if these are two separate sets the AuthGate redirect effect fires on the first (status flips to authenticated while justRegistered is still false) and routes the new user to the home screen instead of onboarding
    await tokenStore.setTokens(res.access_token, res.refresh_token);
    set({ status: 'authenticated', user: res.user, justRegistered: true });
  },
  async login(args) {
    const res = await api.login(args);
    await applyAuthResponse(res, set);
  },
  async logout() {
    // drop the push token while we are still authenticated, otherwise the endpoint (under /v1/me) would reject once the tokens are cleared
    await unregisterForPush();
    const refresh = await tokenStore.getRefresh();
    if (refresh) {
      try {
        await api.logout(refresh);
      } catch {
        /* best-effort */
      }
    }
    await tokenStore.clear();
    // wipe everything that holds the previous user's data so a different login doesnt inherit it
    // the diet store especially cuz its profile drives the engine and a stale one produces wrong verdicts for the next user
    try {
      useDietProfile.getState().reset();
      useSettings.getState().reset();
      db().execSync(`DELETE FROM kv; DELETE FROM pending_check_ins;`);
    } catch {
      /* best-effort */
    }
    set({ status: 'unauthenticated', user: null });
  },
}));
