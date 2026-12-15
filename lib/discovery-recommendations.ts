import AsyncStorage from '@react-native-async-storage/async-storage';
import { Track } from '@/types/music';
import { MusicApi } from '@/lib/api';
import { YTMusicAPI } from '@/lib/ytmusic-api';

const CACHE_KEY = 'YUVI_DISCOVERY_CATALOG_V1';
const CACHE_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_CANDIDATES = 100;
type CacheRecord = { savedAt: number; seedKey: string; tracks: Track[] };

const normalizeTrackText = (value?: string | null): string =>
  (value || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();

const uniqueTracks = (tracks: Track[]): Track[] => {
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
    const artist = normalizeTrackText(track.artist || '');
    const title = normalizeTrackText(track.title || '')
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

export class DiscoveryRecommendations {
  private static inFlight: Promise<Track[]> | null = null;

  static async getCandidates(seedArtists: string[]): Promise<Track[]> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.loadCandidates(seedArtists);
    try {
      return await this.inFlight;
    } finally {
      this.inFlight = null;
    }
  }

  private static async loadCandidates(seedArtists: string[]): Promise<Track[]> {
    const queries = Array.from(new Set(seedArtists
      .map((value) => value.trim())
      .filter(Boolean))).slice(0, 4);
    if (!queries.length) return [];
    const seedKey = queries.map((value) => value.toLowerCase()).join('|');
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        const record = JSON.parse(raw) as CacheRecord;
        if (record.seedKey === seedKey &&
            Date.now() - record.savedAt < CACHE_TTL_MS &&
            Array.isArray(record.tracks)) {
          return record.tracks;
        }
      }
    } catch {}

    // Both existing catalogues are queried concurrently and independently.
    const tasks = queries.flatMap((q) => [
      MusicApi.searchTracks(q, 1, 12).then((response) =>
        response.tracks.map((track) => ({ ...track, provider: 'saavn' as const }))),
      YTMusicAPI.search({ q, type: 'track' }).then((response) => response.tracks),
    ]);

    const settled = await Promise.allSettled(tasks);
    const collected = settled.flatMap((result) =>
      result.status === 'fulfilled' ? result.value : []);
    const tracks = uniqueTracks(collected).slice(0, MAX_CANDIDATES);

    if (tracks.length) {
      try {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({
          savedAt: Date.now(),
          seedKey,
          tracks,
        } satisfies CacheRecord));
      } catch {}
    }
    return tracks;
  }
}
