import { create } from 'zustand';
import { kvGet, kvSet } from '../cache/kv';

export type AlertMode = 'reactive' | 'proactive';

interface Settings {
  alert_mode: AlertMode;
  publish_location: boolean;
}

interface SettingsState {
  loaded: boolean;
  settings: Settings;
  load: () => Promise<void>;
  setAlertMode: (mode: AlertMode) => Promise<void>;
  setPublishLocation: (enabled: boolean) => Promise<void>;
  reset: () => void;
}

const KEY = 'settings';
const DEFAULTS: Settings = { alert_mode: 'reactive', publish_location: false };

async function persist(s: Settings) {
  await kvSet(KEY, s);
}

export const useSettings = create<SettingsState>((set, get) => ({
  loaded: false,
  settings: DEFAULTS,
  async load() {
    const stored = await kvGet<Settings>(KEY);
    set({ settings: stored ?? DEFAULTS, loaded: true });
  },
  async setAlertMode(mode) {
    const next = { ...get().settings, alert_mode: mode };
    set({ settings: next });
    await persist(next);
  },
  async setPublishLocation(enabled) {
    const next = { ...get().settings, publish_location: enabled };
    set({ settings: next });
    await persist(next);
  },
  reset() {
    set({ settings: DEFAULTS, loaded: false });
  },
}));
