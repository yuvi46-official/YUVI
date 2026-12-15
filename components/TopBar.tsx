import React, { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useColorScheme } from '@/hooks/useColorScheme';
import { ThemeMode, useThemeMode } from '@/hooks/theme-mode';
import { User, Settings } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { addRecentQuery } from '@/lib/recent-searches';

interface UseSearchReturn {
  query: string;
  setQuery: (query: string) => void;
  results: any[];
  albums: any[];
  artists: any[];
  playlists: any[];
  isLoading: boolean;
  error: string | null;
  hasMore: boolean;
  searchType: 'track' | 'album' | 'artist' | 'playlist';
  setSearchType: (type: 'track' | 'album' | 'artist' | 'playlist') => void;
  searchTracks: (searchQuery: string, type?: 'track' | 'album' | 'artist' | 'playlist') => Promise<void>;
  loadMore: () => Promise<void>;
  clearResults: () => void;
}

const AnimatedView = Animated.View;
const SEARCH_TABS: { type: 'track' | 'album' | 'artist' | 'playlist'; key: string }[] = [
  { type: 'track', key: 'components.songs_tab' },
  { type: 'album', key: 'components.albums_tab' },
  { type: 'artist', key: 'components.artists_tab' },
  { type: 'playlist', key: 'components.playlists_tab' },
];

function ThemeModeGlyph({ mode, color }: { mode: ThemeMode; color: string }) {
  const motion = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    motion.setValue(0.72);
    Animated.spring(motion, { toValue: 1, useNativeDriver: true, friction: 5, tension: 90 }).start();
  }, [mode, motion]);

  return (
    <AnimatedView style={{ transform: [{ scale: motion }, { rotate: motion.interpolate({ inputRange: [0.72, 1], outputRange: ['-18deg', '0deg'] }) }] }}>
      <Svg width={23} height={23} viewBox="0 0 24 24" fill="none">
        {mode === 'light' ? (
          <>
            <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth="1.8" />
            <Path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.55 1.55m11.04 11.04 1.55 1.55M2 12h2.2m15.6 0H22M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          </>
        ) : mode === 'dark' ? (
          <Path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.7 8.7 0 1 0 20.2 15.2Z" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <>
            <Rect x="3" y="4" width="18" height="13" rx="2" stroke={color} strokeWidth="1.8" />
            <Path d="M8 21h8M12 17v4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
            <Circle cx="12" cy="10.5" r="2.2" stroke={color} strokeWidth="1.5" />
          </>
        )}
      </Svg>
    </AnimatedView>
  );
}

interface TopBarProps {
  currentView: 'home' | 'search';
  onViewChange: (view: 'home' | 'search') => void;
  onSearchClick: () => void;
  onSearchStart: () => void;
  searchState: UseSearchReturn;
  placeholderFontSize?: number;
  autoFocus?: boolean;
}

export function TopBar({
  currentView,
  onViewChange,
  onSearchClick,
  onSearchStart,
  searchState,
  placeholderFontSize = 16,
  autoFocus,
}: TopBarProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== 'light';
  const accent = isDark ? '#1DB954' : '#167c3a';
  const { mode, setMode } = useThemeMode();
  const { t } = useTranslation();
  const { query, setQuery, searchTracks, clearResults, searchType, setSearchType } = searchState;
  const router = useRouter();

  const lastSearchedRef = useRef('');

  useEffect(() => {
    if (currentView !== 'search') return;
    const q = query.trim();
    if (q.length < 2) return;
    const key = `${searchType}:${q}`;
    if (lastSearchedRef.current === key) return;
    const timer = setTimeout(() => {
      lastSearchedRef.current = key;
      searchTracks(q, searchType);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, searchType, currentView, searchTracks]);

  const handleSearchSubmit = () => {
    if (query.trim()) {
      lastSearchedRef.current = `${searchType}:${query.trim()}`;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      searchTracks(query.trim(), searchType);
      addRecentQuery(query);
      onSearchStart();
    }
  };

  const handleSearchTypeToggle = (type: 'track' | 'album' | 'artist' | 'playlist') => {
    Haptics.selectionAsync();
    setSearchType(type);
  };

  const handleSearchChange = (text: string) => {
    setQuery(text);

    if (!text.trim()) {
      clearResults();
    }
  };

  const handleBackPress = () => {
    if (!query.trim()) {
      router.push('/');
    } else {
      onViewChange('home');
      clearResults();
      setQuery('');
    }
  };

  const handleSearchFocus = () => {
    onSearchClick();
  };

  const handleSearchBlur = () => {
  };

  const handleTitlePress = () => {
    // Intentionally no external navigation from the Home header.
  };

  const cycleTheme = () => {
    const nextMode: ThemeMode = mode === 'light' ? 'dark' : mode === 'dark' ? 'auto' : 'light';
    Haptics.selectionAsync();
    setMode(nextMode);
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? '#121212' : '#f5efe6',
          borderBottomColor: isDark ? '#282828' : '#e4d5c5',
        },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.centerContent}>
          {currentView === 'home' ? (
            <View style={styles.homeTitleRow}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Your Library"
                activeOpacity={0.8}
                style={[styles.homeLibraryButton, { borderColor: accent }]}
              >
                <User size={18} color={accent} strokeWidth={2.2} />
              </TouchableOpacity>
              <TouchableOpacity onPress={handleTitlePress} activeOpacity={0.8}>
                <Text style={[styles.title, styles.homeTitle, { color: accent }]}>{t('components.openspot')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.searchViewContainer}>
              <View style={styles.searchRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={handleBackPress}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  style={styles.backButton}
                >
                  <Ionicons name="arrow-back" size={26} color={isDark ? '#fff' : '#2d2219'} />
                </TouchableOpacity>
                <View style={[styles.searchContainer, { backgroundColor: isDark ? '#2a2a2a' : '#fffaf2' }]}>
                  <TextInput
                    style={[styles.searchInput, { fontSize: placeholderFontSize, color: isDark ? '#fff' : '#2d2219' }]}
                    placeholder={t('components.search_placeholder_spotify', { defaultValue: 'What do you want to listen to?' })}
                    placeholderTextColor={isDark ? '#9a9a9a' : '#8a6e5a'}
                    value={query}
                    onChangeText={handleSearchChange}
                    onSubmitEditing={handleSearchSubmit}
                    onFocus={handleSearchFocus}
                    onBlur={handleSearchBlur}
                    autoFocus={autoFocus || currentView === 'search'}
                    returnKeyType="search"
                    selectionColor="#1DB954"
                    cursorColor="#1DB954"
                  />
                  {query.length > 0 && (
                    <TouchableOpacity style={styles.clearButton} onPress={() => handleSearchChange('')}>
                      <Ionicons name="close-circle" size={20} color={isDark ? '#9a9a9a' : '#8a6e5a'} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
              <View style={styles.chipRow}>
                {SEARCH_TABS.map((tab) => {
                  const active = searchType === tab.type;
                  return (
                    <TouchableOpacity
                      key={tab.type}
                      style={[styles.chip, { backgroundColor: active ? accent : isDark ? '#2a2a2a' : '#eadfd2' }]}
                      onPress={() => handleSearchTypeToggle(tab.type)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[styles.chipText, { color: active ? '#000' : isDark ? '#fff' : '#2d2219' }]}
                        allowFontScaling={false}
                        numberOfLines={1}
                      >
                        {t(tab.key)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {currentView === 'home' && (
          <View style={styles.homeActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Theme: ${mode}. Tap to change theme`}
              style={[styles.iconActionButton, { backgroundColor: isDark ? '#1a1a1a' : '#fffaf2' }]}
              onPress={cycleTheme}
              activeOpacity={0.8}
            >
              <ThemeModeGlyph mode={mode} color={accent} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={[styles.iconActionButton, { backgroundColor: isDark ? '#1a1a1a' : '#fffaf2' }]}
              onPress={() => router.push('/settings')}
              activeOpacity={0.8}
            >
              <Settings size={21} color={accent} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1DB954',
    textAlign: 'center',
  },
  homeTitle: {
    textAlign: 'left',
    marginLeft: 8,
  },
  searchViewContainer: {
    gap: 8,
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 28, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', gap: 8 },
  chip: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 18 },
  chipText: { fontSize: 13, fontWeight: '500' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    backgroundColor: '#2a2a2a',
    borderRadius: 24,
    paddingHorizontal: 16,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    height: 44,
  },
  clearButton: {
    marginLeft: 8,
    padding: 2,
  },
  homeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  homeLibraryButton: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  homeActions: {
    marginLeft: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconActionButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});