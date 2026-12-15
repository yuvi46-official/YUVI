import React, { useEffect, useState } from 'react';
import { View, Text, Modal, Pressable, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Track } from '@/types/music';
import { MusicAPI } from '@/lib/music-api';
import { useColorScheme } from '@/hooks/useColorScheme';
import { YuviSmartRadio } from '@/lib/yuvi-smart-radio';

type Listener = (track: Track | null) => void;
const listeners = new Set<Listener>();

export function openRecommendationFeedback(track: Track) {
  listeners.forEach((l) => l(track));
}

export function RecommendationFeedbackHost() {
  const isDark = useColorScheme() !== 'light';
  const [track, setTrack] = useState<Track | null>(null);

  useEffect(() => {
    listeners.add(setTrack);
    return () => {
      listeners.delete(setTrack);
    };
  }, []);

  const close = () => setTrack(null);

  const run = (action: () => Promise<void>) => {
    Haptics.selectionAsync();
    void action();
    close();
  };

  const card = isDark ? '#1f1f1f' : '#fffaf2';
  const text = isDark ? '#fff' : '#2d2219';
  const muted = isDark ? '#a0a0a0' : '#7a6251';
  const rowBg = isDark ? '#2a2a2a' : '#f0e5d7';
  const border = isDark ? '#2f2f2f' : '#e4d5c5';

  const options = track
    ? [
        {
          key: 'hide',
          icon: 'eye-off-outline' as const,
          color: '#4da3ff',
          label: 'Hide song',
          desc: 'Won’t show this song again',
          onPress: () => run(() => YuviSmartRadio.hide(track)),
        },
        {
          key: 'skip',
          icon: 'thumbs-down-outline' as const,
          color: '#ffb020',
          label: 'Not interested',
          desc: 'Show fewer songs like this',
          onPress: () => run(() => YuviSmartRadio.notInterested(track)),
        },
        {
          key: 'artist',
          icon: 'person-remove-outline' as const,
          color: '#ff5c5c',
          label: `Don't recommend ${track.artist}`,
          desc: 'Stop suggesting this artist',
          onPress: () => run(() => YuviSmartRadio.hideArtist(track.artist)),
        },
      ]
    : [];

  return (
    <Modal visible={!!track} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={[styles.card, { backgroundColor: card, borderColor: border }]} onPress={() => {}}>
          <View style={styles.headRow}>
            <View style={[styles.headIcon, { backgroundColor: 'rgba(29,185,84,0.15)' }]}>
              <Ionicons name="sparkles" size={14} color="#1DB954" />
            </View>
            <Text style={[styles.heading, { color: text }]}>Improve recommendations</Text>
            <TouchableOpacity onPress={close} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={20} color={muted} />
            </TouchableOpacity>
          </View>

          {track && (
            <View style={[styles.songRow, { backgroundColor: rowBg }]}>
              <Image source={{ uri: MusicAPI.getOptimalImage(track.images) }} style={styles.cover} contentFit="cover" />
              <View style={styles.songInfo}>
                <Text numberOfLines={1} style={[styles.songTitle, { color: text }]}>{track.title}</Text>
                <Text numberOfLines={1} style={[styles.songArtist, { color: muted }]}>{track.artist}</Text>
              </View>
            </View>
          )}

          {options.map((o) => (
            <TouchableOpacity
              key={o.key}
              style={[styles.option, { borderColor: border }]}
              onPress={o.onPress}
              activeOpacity={0.7}
            >
              <View style={[styles.optIcon, { backgroundColor: o.color + '26' }]}>
                <Ionicons name={o.icon} size={16} color={o.color} />
              </View>
              <View style={styles.optText}>
                <Text numberOfLines={1} style={[styles.optLabel, { color: text }]}>{o.label}</Text>
                <Text numberOfLines={1} style={[styles.optDesc, { color: muted }]}>{o.desc}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 40 },
  card: { width: '100%', maxWidth: 300, borderRadius: 16, borderWidth: 1, padding: 12, gap: 6 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 },
  headIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, fontSize: 15, fontWeight: '700' },
  songRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10 },
  cover: { width: 38, height: 38, borderRadius: 6 },
  songInfo: { flex: 1, minWidth: 0 },
  songTitle: { fontSize: 14, fontWeight: '600' },
  songArtist: { fontSize: 12, marginTop: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, paddingHorizontal: 2, borderTopWidth: StyleSheet.hairlineWidth },
  optIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  optText: { flex: 1, minWidth: 0 },
  optLabel: { fontSize: 14, fontWeight: '500' },
  optDesc: { fontSize: 11, marginTop: 1 },
});
