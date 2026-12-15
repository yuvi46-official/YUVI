import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Track } from '@/types/music';
import { RecentItem, addRecent, clearRecents, useRecentItems } from '@/lib/recent-searches';

interface RecentSearchesProps {
  onTrackSelect: (track: Track, trackList?: Track[], startIndex?: number) => void;
  onQueryPress: (query: string) => void;
}

const KIND_LABEL: Record<RecentItem['kind'], string> = {
  query: '',
  track: 'Song',
  album: 'Album',
  artist: 'Artist',
  playlist: 'Playlist',
};

export function RecentSearches({ onTrackSelect, onQueryPress }: RecentSearchesProps) {
  const isDark = useColorScheme() !== 'light';
  const router = useRouter();
  const items = useRecentItems();

  if (items.length === 0) return null;

  const queries = items.filter((i) => i.kind === 'query').slice(0, 5);
  const media = items.filter((i) => i.kind !== 'query');

  const primary = isDark ? '#fff' : '#2d2219';
  const secondary = isDark ? '#a0a0a0' : '#806b59';
  const chipBg = isDark ? '#2a2a2a' : '#eadfd2';

  const open = (item: RecentItem) => {
    Haptics.selectionAsync();
    if (item.kind === 'query') {
      onQueryPress(item.title);
      return;
    }
    addRecent(item);
    if (item.kind === 'track' && item.track) {
      onTrackSelect(item.track, [item.track], 0);
      return;
    }
    router.push({
      pathname: '/media/[type]/[id]',
      params: { type: item.kind, id: item.id, title: item.title, image: item.image, from: '/search' },
    });
  };

  const subtitle = (item: RecentItem) =>
    item.kind === 'track' || item.kind === 'album'
      ? `${KIND_LABEL[item.kind]} • ${item.subtitle}`
      : KIND_LABEL[item.kind];

  return (
    <FlatList
      data={media}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View>
          <View style={styles.headerRow}>
            <Text style={[styles.heading, { color: primary }]}>Recents</Text>
            <TouchableOpacity
              accessibilityLabel="Clear all recents"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              onPress={() => { Haptics.selectionAsync(); clearRecents(); }}
            >
              <Text style={[styles.clearAll, { color: secondary }]}>Clear all</Text>
            </TouchableOpacity>
          </View>
          {queries.length > 0 && (
            <View style={styles.chipWrap}>
              {queries.map((q) => (
                <TouchableOpacity
                  key={`q-${q.id}`}
                  style={[styles.chip, { backgroundColor: chipBg }]}
                  onPress={() => open(q)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="search" size={13} color={secondary} />
                  <Text numberOfLines={1} style={[styles.chipText, { color: primary }]}>{q.title}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.row} onPress={() => open(item)} activeOpacity={0.7}>
          <Image
            source={{ uri: item.image }}
            style={[styles.cover, item.kind === 'artist' && styles.coverRound, { backgroundColor: chipBg }]}
            contentFit="cover"
          />
          <View style={styles.info}>
            <Text numberOfLines={1} style={[styles.title, { color: primary }]}>{item.title}</Text>
            <Text numberOfLines={1} style={[styles.subtitle, { color: secondary }]}>{subtitle(item)}</Text>
          </View>
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 14, paddingBottom: 180 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 4 },
  heading: { fontSize: 18, fontWeight: '700' },
  clearAll: { fontSize: 13 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12, borderRadius: 15, maxWidth: '100%' },
  chipText: { fontSize: 13, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56 },
  cover: { width: 44, height: 44, borderRadius: 4 },
  coverRound: { borderRadius: 22 },
  info: { flex: 1, minWidth: 0 },
  title: { fontSize: 15 },
  subtitle: { fontSize: 13, marginTop: 2 },
});
