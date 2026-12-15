import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

type SupabaseSession = {
  access_token?: string;
  refresh_token?: string;
  user?: { id?: string; email?: string };
  [key: string]: unknown;
};
type YuviListeningEvent = {
  id: string; provider?: string; type: string; at: number; artist?: string;
  genre?: string; language?: string | null; mood?: string | string[] | null; seconds?: number;
};
type YuviCloudConfig = { url: string; anonKey: string };
type JsonRecord = Record<string, unknown>;

const CONFIG = 'YUVI_SUPABASE_CONFIG_V1';
const SESSION = 'YUVI_SUPABASE_SESSION_V1';
const PENDING = 'YUVI_CLOUD_PENDING_EVENTS_V1';

async function cfg(): Promise<YuviCloudConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG);
    const saved: JsonRecord = raw ? JSON.parse(raw) as JsonRecord : {};
    const extra = (Constants.expoConfig?.extra || {}) as JsonRecord;
    const url = String(saved.url || extra.supabaseUrl || '').trim().replace(/\/$/, '');
    const anonKey = String(saved.anonKey || extra.supabaseAnonKey || '').trim();
    return url && anonKey ? { url, anonKey } : null;
  } catch { return null; }
}
async function sess(): Promise<SupabaseSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION);
    return raw ? JSON.parse(raw) as SupabaseSession : null;
  } catch { return null; }
}
let refreshInFlight: Promise<SupabaseSession | null> | null = null;

async function refreshSession(config: YuviCloudConfig, refreshToken: string): Promise<SupabaseSession | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const response = await fetch(config.url + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: {
          apikey: config.anonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!response.ok) return null;
      const data = await response.json() as SupabaseSession;
      if (!data?.access_token || !data?.refresh_token) return null;
      await AsyncStorage.setItem(SESSION, JSON.stringify(data));
      return data;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function req(path: string, options: RequestInit = {}, auth = true): Promise<any> {
  const config = await cfg();
  if (!config) throw new Error('Configure Supabase Project URL and publishable/anon key in Account.');
  const session = auth ? await sess() : null;

  const send = (accessToken?: string) => {
    const headers: Record<string, string> = {
      apikey: config.anonKey,
      'Content-Type': 'application/json',
      ...((options.headers || {}) as Record<string, string>),
    };
    // Publishable keys belong in the apikey header, not as Bearer tokens.
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return fetch(config.url + path, { ...options, headers });
  };

  let response = await send(session?.access_token);
  if (response.status === 401 && auth && session?.refresh_token) {
    const refreshed = await refreshSession(config, session.refresh_token);
    if (refreshed?.access_token) {
      response = await send(refreshed.access_token);
    }
  }

  const raw = await response.text();
  let data: any = raw;
  try { data = raw ? JSON.parse(raw) as any : null; } catch { /* plain-text response */ }
  if (!response.ok) {
    const errorData = (data && typeof data === 'object' ? data : {}) as JsonRecord;
    throw new Error(String(errorData.msg || errorData.message || errorData.error_description ||
      errorData.hint || (typeof data === 'string' ? data : '') || `Supabase error ${response.status}`));
  }
  return data;
}

export const YuviCloud = {
  async saveConfig(url: string, anonKey: string): Promise<void> {
    const normalizedUrl = url.trim().replace(/\/$/, '');
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(normalizedUrl) || anonKey.trim().length < 20)
      throw new Error('Invalid Supabase URL or publishable/anon key.');
    await AsyncStorage.setItem(CONFIG, JSON.stringify({ url: normalizedUrl, anonKey: anonKey.trim() }));
  },
  async getConfigStatus(): Promise<boolean> { return !!(await cfg()); },
  async testConnection(): Promise<string> {
    const config = await cfg();
    if (!config) throw new Error('Configure Supabase Project URL and publishable/anon key first.');
    // For an unauthenticated connectivity check, send only the publishable
    // key in apikey. A publishable key is not a user JWT Bearer token.
    const headers = { apikey: config.anonKey };
    const [authResult, dbResult] = await Promise.all([
      fetch(config.url + '/auth/v1/settings', { method: 'GET', headers }),
      fetch(config.url + '/rest/v1/yuvi_profiles?select=user_id&limit=0', { method: 'GET', headers }),
    ]);
    const authStatus = authResult.ok ? 'reachable' : `HTTP ${authResult.status}`;
    const dbStatus = dbResult.ok ? 'reachable' :
      dbResult.status === 404 ? 'table missing (HTTP 404)' : `HTTP ${dbResult.status}`;
    if (!authResult.ok || !dbResult.ok) {
      throw new Error(`Auth: ${authStatus}; Database: ${dbStatus}`);
    }
    return `Supabase connected. Auth: ${authStatus}; Database: ${dbStatus}.`;
  },
  async currentUser(): Promise<SupabaseSession['user'] | null> { return (await sess())?.user || null; },
  async sendPasswordRecovery(email: string): Promise<void> {
    const config = await cfg();
    if (!config) throw new Error('Configure Supabase Project URL and publishable/anon key first.');
    const redirectTo = encodeURIComponent('yuvi://account');
    await req(`/auth/v1/recover?redirect_to=${redirectTo}`, {
      method: 'POST', body: JSON.stringify({ email: email.trim() })
    }, false);
  },
  async setRecoverySession(accessToken: string, refreshToken?: string): Promise<void> {
    await AsyncStorage.setItem(SESSION, JSON.stringify({
      access_token: accessToken, refresh_token: refreshToken || '', user: null
    }));
  },
  async updateRecoveryPassword(password: string): Promise<void> {
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');
    await req('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) });
    await AsyncStorage.removeItem(SESSION);
  },
  async signUp(email: string, password: string): Promise<any> {
    const data = await req('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
    if (data?.access_token) await AsyncStorage.setItem(SESSION, JSON.stringify(data));
    return data;
  },
  async signIn(email: string, password: string): Promise<any> {
    const data = await req('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }, false);
    await AsyncStorage.setItem(SESSION, JSON.stringify(data));
    await this.flushPending();
    return data;
  },
  async signOut(): Promise<void> {
    try { await req('/auth/v1/logout', { method: 'POST' }); }
    finally { await AsyncStorage.removeItem(SESSION); }
  },
  async updatePreferences(preferences: Record<string, unknown>): Promise<void> {
    const userId = (await sess())?.user?.id;
    if (!userId) return;
    await req('/rest/v1/yuvi_profiles?on_conflict=user_id', { method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: userId, preferences, updated_at: new Date().toISOString() }) });
  },
  async getPreferences(): Promise<Record<string, unknown> | null> {
    const userId = (await sess())?.user?.id;
    if (!userId) return null;
    const rows = await req(`/rest/v1/yuvi_profiles?select=preferences&user_id=eq.${encodeURIComponent(userId)}&limit=1`);
    return rows?.[0]?.preferences || null;
  },
  async pending(): Promise<YuviListeningEvent[]> {
    try {
      const raw = await AsyncStorage.getItem(PENDING);
      const value: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(value) ? value as YuviListeningEvent[] : [];
    } catch { return []; }
  },
  async syncEvent(event: YuviListeningEvent): Promise<void> {
    const userId = (await sess())?.user?.id;
    if (!userId) {
      const queue = await this.pending();
      await AsyncStorage.setItem(PENDING, JSON.stringify([event, ...queue].slice(0, 1000)));
      return;
    }
    try {
      await req('/rest/v1/yuvi_listening_events', { method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ user_id: userId, track_key: event.id, provider: event.provider,
          event_type: event.type, occurred_at: new Date(event.at).toISOString(), artist: event.artist,
          genre: event.genre, language: event.language || null, mood: event.mood || null, seconds: event.seconds || 0 }) });
    } catch (error) {
      const queue = await this.pending();
      await AsyncStorage.setItem(PENDING, JSON.stringify([event, ...queue].slice(0, 1000)));
      console.warn('[YUVI Cloud] queued event', error);
    }
  },
  async flushPending(): Promise<void> {
    const queue = (await this.pending()).reverse();
    const left: YuviListeningEvent[] = [];
    for (const event of queue) {
      try {
        const userId = (await sess())?.user?.id;
        if (!userId) { left.unshift(event); continue; }
        await req('/rest/v1/yuvi_listening_events', { method: 'POST', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ user_id: userId, track_key: event.id, provider: event.provider,
            event_type: event.type, occurred_at: new Date(event.at).toISOString(), artist: event.artist,
            genre: event.genre, language: event.language || null, mood: event.mood || null, seconds: event.seconds || 0 }) });
      } catch { left.unshift(event); }
    }
    await AsyncStorage.setItem(PENDING, JSON.stringify(left.slice(0, 1000)));
  },
  async collaborativeScores(): Promise<Record<string, number>> {
    const userId = (await sess())?.user?.id;
    if (!userId) return {};
    try {
      const rows = await req('/rest/v1/rpc/yuvi_collaborative_recommendations', { method: 'POST',
        body: JSON.stringify({ target_user_id: userId, result_limit: 100 }) });
      const output: Record<string, number> = {};
      (Array.isArray(rows) ? rows : []).forEach((row: JsonRecord) => {
        if (row.track_key) output[String(row.track_key)] = Number(row.score) || 0;
      });
      return output;
    } catch (error) {
      console.warn('[YUVI Cloud] collaborative ranking unavailable', error);
      return {};
    }
  },
};
