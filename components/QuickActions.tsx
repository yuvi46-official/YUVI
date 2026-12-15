import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useTranslation } from 'react-i18next';
import { typography } from '@/constants/typography';

interface QuickActionsProps {
  onShuffleLiked: () => void;
  onDownloads: () => void;
  onLibrary: () => void;
}

export function QuickActions({ onShuffleLiked, onDownloads, onLibrary }: QuickActionsProps) {
  const scheme = useColorScheme();
  const isDark = scheme !== 'light';
  const accent = isDark ? '#1DB954' : '#167c3a';
  const { t } = useTranslation();

  const pills = [
    { icon: 'shuffle-outline' as const, label: t('home.shuffle_liked'), onPress: onShuffleLiked },
    { icon: 'download-outline' as const, label: t('tabs.downloads'), onPress: onDownloads },
    { icon: 'library-outline' as const, label: t('tabs.library'), onPress: onLibrary },
  ];

  const anims = useRef(pills.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.stagger(
      90,
      anims.map((v) => Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }))
    ).start();
  }, [anims]);

  return (
    <View style={styles.column}>
      {pills.map((pill, i) => (
        <Animated.View
          key={pill.label}
          style={[
            styles.slot,
            {
              opacity: anims[i],
              transform: [{ translateX: anims[i].interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
            },
          ]}
        >
          <TouchableOpacity
            style={[styles.pill, { backgroundColor: accent }]}
            onPress={pill.onPress}
            activeOpacity={0.8}
          >
            <Ionicons name={pill.icon} size={15} color="#fff" style={styles.pillIcon} />
            <Text style={styles.pillLabel} numberOfLines={1}>{pill.label}</Text>
          </TouchableOpacity>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    width: 132,
    gap: 8,
  },
  slot: {
    flex: 1,
  },
  pill: {
    flex: 1,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderRadius: 18,
  },
  pillIcon: {
    marginRight: 6,
  },
  pillLabel: {
    ...typography.pill,
    fontSize: 12,
    color: '#fff',
    flex: 1,
  },
});
