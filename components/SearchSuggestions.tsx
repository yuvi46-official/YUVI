import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useColorScheme } from '@/hooks/useColorScheme';
import { MusicAPI } from '@/lib/music-api';
import { Track } from '@/types/music';

type Suggestion =
  | { kind: 'track'; id: string; title: string; subtitle: string; image: string; track: Track }
  | { kind: 'artist' | 'playlist'; id: string; title: string; subtitle: string; image: string };

interface SearchSuggestionsProps {
  query: string;
  onSubmit: () => void;
  onTrackSelect: (track: Track) => void;
}

const DEBOUNCE_MS = 250;

export function SearchSuggestions({ query, onSubmit, onTrackSelect }: SearchSuggestionsProps) {
  const isDark = useColorScheme() !== 'light';
  const router = useRouter();
  const [items, setItems] = useState<Suggestion[]>([]);
  const q = query.trim();

  useEffect(() => {
    if (!q) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const [tracks, artists, playlists] = await Promise.all([
        MusicAPI.search({ q, page: 1, type: 'track' }).catch(() => null),
        MusicAPI.search({ q, page: 1, type: 'artist' }).catch(() => null),
        MusicAPI.search({ q, page: 1, type: 'playlist' }).catch(() => null),
      ]);
      if (cancelled) return;
      const next: Suggestion[] = [];
      (tracks?.tracks ?? []).slice(0, 5).forEach((t) =>
        next.push({ kind: 'track', id: String(t.id), title: t.title, subtitle: `Song • ${t.artist}`, image: MusicAPI.getOptimalImage(t.images), track: t })
      );
      (artists?.artists ?? []).slice(0, 2).forEach((a) =>
        next.push({ kind: 'artist', id: String(a.id), title: a.name, subtitle: 'Artist', image: MusicAPI.getOptimalImage(a.images) })
      );
      (playlists?.playlists ?? []).slice(0, 2).forEach((p) =>
        next.push({ kind: 'playlist', id: String(p.id), title: p.name, subtitle: 'Playlist', image: MusicAPI.getOptimalImage(p.images) })
      );
      setItems(next);
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q]);

  const primary = isDark ? '#fff' : '#2d2219';
  const secondary = isDark ? '#a0a0a0' : '#806b59';

  const open = (item: Suggestion) => {
    Haptics.selectionAsync();
    if (item.kind === 'track') {
      onTrackSelect(item.track);
      return;
    }
    router.push({
      pathname: '/media/[type]/[id]',
      params: { type: item.kind, id: item.id, title: item.title, image: item.image, from: '/search' },
    });
  };

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <TouchableOpacity style={styles.row} onPress={onSubmit} activeOpacity={0.7}>
          <View style={[styles.cover, styles.searchIcon, { backgroundColor: isDark ? '#2a2a2a' : '#eadfd2' }]}>
            <Ionicons name="search" size={22} color={primary} />
          </View>
          <View style={styles.info}>
            <Text numberOfLines={1} style={[styles.title, { color: primary }]}>{`Search for "${q}"`}</Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color={secondary} />
        </TouchableOpacity>
      }
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.row} onPress={() => open(item)} activeOpacity={0.7}>
          <Image
            source={{ uri: item.image }}
            style={[styles.cover, item.kind === 'artist' && styles.coverRound, { backgroundColor: isDark ? '#2a2a2a' : '#eadfd2' }]}
            contentFit="cover"
          />
          <View style={styles.info}>
            <Text numberOfLines={1} style={[styles.title, { color: primary }]}>{item.title}</Text>
            <Text numberOfLines={1} style={[styles.subtitle, { color: secondary }]}>{item.subtitle}</Text>
          </View>
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 14, paddingBottom: 180 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  cover: { width: 48, height: 48, borderRadius: 4 },
  coverRound: { borderRadius: 24 },
  searchIcon: { alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  info: { flex: 1, minWidth: 0 },
  title: { fontSize: 16 },
  subtitle: { fontSize: 13, marginTop: 2 },
});
