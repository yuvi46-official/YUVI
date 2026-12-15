import { Track } from '../types/music';

const normalize = (value?: string | null): string =>
  (value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

const words = (value?: string | null): string[] =>
  normalize(value).split(/\s+/).filter((word) => word.length > 2);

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

/** Ranks the already-loaded catalogue locally; no stream/network work occurs here. */
export function buildPersonalizedRecommendations(
  candidates: Track[],
  recentlyPlayed: Track[],
  liked: Track[],
  currentTrack?: Track | null,
  limit = 20,
): Track[] {
  const seeds = uniqueTracks([...liked, ...recentlyPlayed]).slice(0, 40);
  if (!seeds.length || !candidates.length) return [];

  const artistWeights = new Map<string, number>();
  const genreWeights = new Map<string, number>();
  const tokenWeights = new Map<string, number>();

  seeds.forEach((track, index) => {
    const weight = Math.max(0.35, 1 - index / Math.max(seeds.length * 1.25, 1));
    const artist = normalize(track.artist);
    const genre = normalize(track.genre || track.genreSlug);
    if (artist) artistWeights.set(artist, (artistWeights.get(artist) || 0) + weight * 2.4);
    if (genre) genreWeights.set(genre, (genreWeights.get(genre) || 0) + weight * 1.8);
    words(track.title).forEach((token) => tokenWeights.set(token, (tokenWeights.get(token) || 0) + weight * 0.35));
  });

  const seedIds = new Set(seeds.map((track) => `${track.provider || 'default'}:${String(track.id)}`));
  const currentId = currentTrack ? `${currentTrack.provider || 'default'}:${String(currentTrack.id)}` : '';

  return uniqueTracks(candidates)
    .filter((track) => {
      const key = `${track.provider || 'default'}:${String(track.id)}`;
      return !seedIds.has(key) && key !== currentId && track.streamable !== false;
    })
    .map((track) => {
      let score = 0;
      const artist = normalize(track.artist);
      const genre = normalize(track.genre || track.genreSlug);
      if (artist) score += artistWeights.get(artist) || 0;
      if (genre) score += genreWeights.get(genre) || 0;
      words(track.title).forEach((token) => { score += tokenWeights.get(token) || 0; });
      return { track, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ track }) => track);
}
