import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Track } from '@/types/music';
import { MusicAPI } from '@/lib/music-api';
import { useColorScheme } from '@/hooks/useColorScheme';
import { typography } from '@/constants/typography';
import { openRecommendationFeedback } from '@/components/RecommendationFeedback';

interface BaseProps {
  tracks: Track[];
  onTrackSelect: (track: Track, trackList?: Track[], startIndex?: number) => void;
  isPlaying: boolean;
  currentTrack: Track | null;
}

function useListTheme() {
  const scheme = useColorScheme();
  const isDark = scheme !== 'light';
  return {
    accent: isDark ? '#1DB954' : '#167c3a',
    text: isDark ? '#fff' : '#2d2219',
    muted: isDark ? '#888' : '#7a6251',
    placeholder: isDark ? '#242424' : '#efe4d6',
  };
}

function openFeedback(item: Track) {
  openRecommendationFeedback(item);
}

interface SquareProps extends BaseProps {
  size: number;
  showArtist?: boolean;
}

export function SquareTrackList({ tracks, size, showArtist = true, onTrackSelect, isPlaying, currentTrack }: SquareProps) {
  const th = useListTheme();
  return (
    <FlatList
      data={tracks}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyExtractor={(item, index) => `${item.id}-${index}`}
      contentContainerStyle={styles.shelf}
      renderItem={({ item, index }) => {
        const isCurrent = currentTrack?.id === item.id;
        return (
          <TouchableOpacity
            activeOpacity={0.85}
            style={{ width: size, marginRight: 12 }}
            onPress={() => onTrackSelect(item, tracks, index)}
            onLongPress={() => openFeedback(item)}
            delayLongPress={350}
          >
            <View
              style={[
                styles.art,
                { width: size, height: size, backgroundColor: th.placeholder },
                isCurrent && { borderWidth: 2, borderColor: th.accent },
              ]}
            >
              <Image source={{ uri: MusicAPI.getOptimalImage(item.images) }} style={styles.fill} contentFit="cover" />
              {size >= 100 && (
                <View style={[styles.badge, { backgroundColor: th.accent }]}>
                  <Ionicons name={isCurrent && isPlaying ? 'pause' : 'play'} size={16} color="#fff" />
                </View>
              )}
            </View>
            <Text style={[styles.title, { color: isCurrent ? th.accent : th.text }]} numberOfLines={1}>
              {item.title}
            </Text>
            {showArtist && (
              <Text style={[styles.artist, { color: th.muted }]} numberOfLines={1}>
                {item.artist}
              </Text>
            )}
          </TouchableOpacity>
        );
      }}
    />
  );
}

interface RowsProps extends BaseProps {
  queue?: Track[];
}

export function TrackRows({ tracks, queue, onTrackSelect, isPlaying, currentTrack }: RowsProps) {
  const th = useListTheme();
  const list = queue ?? tracks;
  return (
    <View style={styles.rows}>
      {tracks.map((item, index) => {
        const isCurrent = currentTrack?.id === item.id;
        return (
          <TouchableOpacity
            key={`${item.id}-${index}`}
            activeOpacity={0.8}
            style={styles.row}
            onPress={() => onTrackSelect(item, list, index)}
            onLongPress={() => openFeedback(item)}
            delayLongPress={350}
          >
            <View style={[styles.rowArt, { backgroundColor: th.placeholder }]}>
              <Image source={{ uri: MusicAPI.getOptimalImage(item.images) }} style={styles.fill} contentFit="cover" />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: isCurrent ? th.accent : th.text }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.artist, { color: th.muted }]} numberOfLines={1}>
                {item.artist}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityLabel={`Recommendation options for ${item.title}`}
              hitSlop={8}
              onPress={() => openFeedback(item)}
              style={styles.rowIcon}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={th.muted} />
            </TouchableOpacity>
            <Ionicons
              name={isCurrent && isPlaying ? 'pause-circle' : 'play-circle'}
              size={34}
              color={th.accent}
            />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { paddingLeft: 16, paddingRight: 4, paddingTop: 4, paddingBottom: 4 },
  art: { borderRadius: 10, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...typography.bodyBold, fontSize: 13, lineHeight: 18, marginTop: 6 },
  artist: { ...typography.caption },
  rows: { paddingHorizontal: 16, paddingTop: 4, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowArt: { width: 52, height: 52, borderRadius: 8, overflow: 'hidden' },
  rowText: { flex: 1 },
  rowTitle: { ...typography.bodyBold },
  rowIcon: { padding: 4 },
});
