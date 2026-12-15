import AsyncStorage from '@react-native-async-storage/async-storage';
import { Track } from '@/types/music';
import { DiscoveryRecommendations } from '@/lib/discovery-recommendations';
import { YuviCloud } from '@/lib/yuvi-cloud';

const EVENTS_KEY = 'YUVI_LISTENING_EVENTS_V1';
const HIDDEN_KEY = 'YUVI_HIDDEN_RECOMMENDATIONS_V1';
const HIDDEN_ARTISTS_KEY = 'YUVI_HIDDEN_ARTISTS_V1';
const PREFERENCES_KEY = 'YUVI_RECOMMENDATION_PREFERENCES_V1';
const MAX_EVENTS = 1000;
export type RecommendationPreferences = {
  preferredGenres: string[];
  preferredLanguages: string[];
  preferredMoods: string[];
};

export type ListeningEvent = {
  id: string;
  provider: string;
  type: 'play' | 'skip' | 'complete' | 'like' | 'replay';
  at: number;
  seconds?: number;
  artist: string;
  genre: string;
  language?: string;
  mood?: string;
};
const keyOf = (t: Track) => `${t.provider || 'saavn'}:${String(t.id)}`;
const normalize = (value?: string | null) =>
  (value || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
const tokensOf = (value?: string | null) => normalize(value).split(/\s+/).filter((part) => part.length > 2);

const dedupeCandidates = (tracks: Track[]): Track[] => {
  const seenIds = new Set<string>();
  const seenIsrc = new Set<string>();
  const fingerprints: Array<{ artist: string; title: string; duration: number }> = [];
  return tracks.filter((track) => {
    if (!track.id) return false;
    const id = `${track.provider || 'saavn'}:${String(track.id)}`;
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    const isrc = (track.isrc || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
    if (isrc && isrc.length >= 10) {
      if (seenIsrc.has(isrc)) return false;
      seenIsrc.add(isrc);
      return true;
    }
    const artist = normalize(track.artist || '');
    const title = normalize(track.title || '')
      .replace(/(feat|featuring|ft)/g, ' ')
      .replace(/\s+/g, ' ').trim();
    const duration = Number(track.duration) || 0;
    if (artist && title) {
      const duplicate = fingerprints.some((item) =>
        item.artist === artist && item.title === title &&
        (item.duration <= 0 || duration <= 0 || Math.abs(item.duration - duration) <= 12000)
      );
      if (duplicate) return false;
      fingerprints.push({ artist, title, duration });
    }
    return true;
  });
};

async function readArray<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value as T[] : [];
  } catch { return []; }
}

export class YuviSmartRadio {
  static async record(track: Track, type: ListeningEvent['type'], seconds = 0): Promise<void> {
    try {
      const events = await readArray<ListeningEvent>(EVENTS_KEY);
      events.unshift({
        id: keyOf(track),
        provider: track.provider || 'saavn',
        type,
        at: Date.now(),
        seconds: Math.max(0, Math.round(seconds)),
        artist: track.artist || '',
        genre: track.genre || track.genreSlug || '',
        language: track.language || '',
        mood: Array.isArray(track.mood) ? track.mood.join(',') : (track.mood || ''),
      });
      void YuviCloud.syncEvent(events[0]);
      await AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
    } catch (error) {
      console.warn('[YUVI Radio] event save failed', error);
    }
  }

  static async getEvents(): Promise<ListeningEvent[]> {
    return readArray<ListeningEvent>(EVENTS_KEY);
  }

  static async hide(track: Track): Promise<void> {
    const ids = await readArray<string>(HIDDEN_KEY);
    const key = keyOf(track);
    await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([key, ...ids.filter((id) => id !== key)].slice(0, 500)));
  }

  static async notInterested(track: Track): Promise<void> {
    await this.hide(track);
    await this.record(track, 'skip');
  }

  static async hideArtist(artistName: string): Promise<void> {
    const name = normalize(artistName);
    if (!name) return;
    const artists = await readArray<string>(HIDDEN_ARTISTS_KEY);
    await AsyncStorage.setItem(HIDDEN_ARTISTS_KEY, JSON.stringify([name, ...artists.filter((item) => item !== name)].slice(0, 300)));
  }

  static async getHidden(): Promise<string[]> {
    return readArray<string>(HIDDEN_KEY);
  }

  static async getHiddenArtists(): Promise<string[]> {
    return readArray<string>(HIDDEN_ARTISTS_KEY);
  }

  static async getPreferences(): Promise<RecommendationPreferences> {
    try {
      const raw = await AsyncStorage.getItem(PREFERENCES_KEY);
      const value = raw ? JSON.parse(raw) : {};
      return {
        preferredGenres: Array.isArray(value.preferredGenres) ? value.preferredGenres : [],
        preferredLanguages: Array.isArray(value.preferredLanguages) ? value.preferredLanguages : [],
        preferredMoods: Array.isArray(value.preferredMoods) ? value.preferredMoods : [],
      };
    } catch { return { preferredGenres: [], preferredLanguages: [], preferredMoods: [] }; }
  }

  static async setPreferences(preferences: RecommendationPreferences): Promise<void> {
    await AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    void YuviCloud.updatePreferences(preferences).catch((error) => console.warn('[YUVI Cloud] preference sync failed', error));
  }

  static async rank(candidates: Track[], recent: Track[], liked: Track[], limit = 30): Promise<Track[]> {
    const [events, hidden, hiddenArtists, preferences, collaborative] = await Promise.all([
      this.getEvents(), this.getHidden(), readArray<string>(HIDDEN_ARTISTS_KEY), this.getPreferences(), YuviCloud.collaborativeScores(),
    ]);
    const artist = new Map<string, number>();
    const genre = new Map<string, number>();
    const skips = new Map<string, number>();
    const plays = new Map<string, number>();

    for (const event of events) {
      const ageDays = Math.max(0, (Date.now() - event.at) / 86400000);
      const recency = Math.exp(-ageDays / 21);
      const value = event.type === 'like' ? 5
        : event.type === 'complete' ? 2.5
        : event.type === 'replay' ? 2.2
        : event.type === 'play' ? 0.8 : -3.5;
      const a = normalize(event.artist);
      const g = normalize(event.genre);
      if (a) artist.set(a, (artist.get(a) || 0) + value * recency);
      if (g) genre.set(g, (genre.get(g) || 0) + value * recency * 0.75);
      if (event.type === 'skip') skips.set(event.id, (skips.get(event.id) || 0) + 1);
      if (event.type === 'play') plays.set(event.id, (plays.get(event.id) || 0) + 1);
    }

    liked.forEach((track) => {
      const a = normalize(track.artist), g = normalize(track.genre || track.genreSlug);
      if (a) artist.set(a, (artist.get(a) || 0) + 6);
      if (g) genre.set(g, (genre.get(g) || 0) + 2.5);
    });
    recent.slice(0, 30).forEach((track) => {
      const a = normalize(track.artist), g = normalize(track.genre || track.genreSlug);
      if (a) artist.set(a, (artist.get(a) || 0) + 0.6);
      if (g) genre.set(g, (genre.get(g) || 0) + 0.4);
    });

    const recentlyPlayed = new Set(recent.slice(0, 10).map(keyOf));
    return dedupeCandidates(candidates)
      .filter((track) => {
        const id = keyOf(track);
        const a = normalize(track.artist);
        return Boolean(track.id) && track.streamable !== false &&
          !hidden.includes(id) && !hiddenArtists.includes(a) &&
          !recentlyPlayed.has(id) && (skips.get(id) || 0) < 3;
      })
      .map((track) => {
        const id = keyOf(track);
        const a = normalize(track.artist), g = normalize(track.genre || track.genreSlug);
        const artistAffinity = (artist.get(a) || 0) + tokensOf(a).reduce((sum, token) => sum + (artist.get(token) || 0) * 0.22, 0);
        const genreAffinity = (genre.get(g) || 0) + tokensOf(g).reduce((sum, token) => sum + (genre.get(token) || 0) * 0.3, 0);
        const language = normalize(track.language || '');
        const moods = normalize(Array.isArray(track.mood) ? track.mood.join(' ') : (track.mood || ''));
        const preferredGenreBoost = preferences.preferredGenres.some((item) =>
          Boolean(g) && (g.includes(normalize(item)) || normalize(item).includes(g))
        ) ? 2.5 : 0;
        const languageBoost = preferences.preferredLanguages.some((item) => { const wanted=normalize(item); return !!language && !!wanted && (language===wanted || language.includes(wanted) || wanted.includes(language)); }) ? 4 : 0;
        const moodBoost = preferences.preferredMoods.some((item) => { const wanted=normalize(item); return !!moods && !!wanted && (moods.includes(wanted) || wanted.includes(moods)); }) ? 3.5 : 0;
        const collaborativeBoost = (collaborative as Record<string, number>)[id] || 0;
        const hour = new Date().getHours();
        const contextBoost = hour >= 5 && hour < 11
          ? (g.includes('acoustic') || g.includes('soft') || g.includes('classical') ? 0.8 : 0)
          : hour >= 21 || hour < 5
            ? (g.includes('chill') || g.includes('ambient') || g.includes('slow') ? 0.8 : 0)
            : 0;
        const score = artistAffinity + genreAffinity + preferredGenreBoost + languageBoost + moodBoost + collaborativeBoost + contextBoost -
          (skips.get(id) || 0) * 4 + Math.min(plays.get(id) || 0, 4) * 0.15;
        return { track, score };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, limit)
      .map(({ track }) => track);
  }

  static async buildDailyMix(recent: Track[], liked: Track[], limit = 30): Promise<Track[]> {
    const seeds = [...liked, ...recent].slice(0, 30);
    const artists = Array.from(new Set(seeds.map((track) => track.artist).filter(Boolean))).slice(0, 4);
    if (!artists.length) return [];
    const candidates = await DiscoveryRecommendations.getCandidates(artists);
    return this.rank(candidates, recent, liked, limit);
  }

  static async buildRadio(seed: Track, recent: Track[], liked: Track[], limit = 30): Promise<Track[]> {
    const artists = [seed.artist, ...recent.slice(0, 8).map((track) => track.artist)].filter(Boolean);
    const candidates = await DiscoveryRecommendations.getCandidates(Array.from(new Set(artists)).slice(0, 4));
    const ranked = await this.rank(candidates, recent, liked, limit + 1);
    const seedKey = keyOf(seed);
    return ranked.filter((track) => keyOf(track) !== seedKey).slice(0, limit);
  }
}

// YUVI_SMART_RADIO_V2
