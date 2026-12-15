import React, { useMemo, useState, createContext, useRef, useEffect } from 'react';
import { Tabs, usePathname } from 'expo-router';
import { Player } from '@/components/Player';
import { QueueDisplay } from '@/components/QueueDisplay';
import { useMusicQueue } from '@/hooks/useMusicQueue';
import { HapticTab } from '@/components/HapticTab';
import TabBarBackground from '@/components/ui/TabBarBackground';
import { useColorScheme } from '@/hooks/useColorScheme';
import { Track } from '@/types/music';
import { View, Modal, Text, TouchableOpacity, StyleSheet, Linking, ScrollView, Platform } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { MusicAPI } from '@/lib/music-api';
import { useConnectivity } from '@/hooks/useConnectivity';
import { OfflineBanner } from '@/components/OfflineBanner';
import { Ionicons } from '@expo/vector-icons';
import { Home, Search } from 'lucide-react-native';
import Constants from 'expo-constants';
import { useApiStatus } from '@/hooks/useApiStatus';
import { useToast } from '@/hooks/useToast';
import { YuviSmartRadio } from '@/lib/yuvi-smart-radio';
import { DiscoveryRecommendations } from '@/lib/discovery-recommendations';
import { useLikedSongs } from '@/hooks/useLikedSongs';

interface PlatformUpdateConfig {
  latest_version: string;
  min_supported_version: string;
  force_update: boolean;
  changelog: Record<string, string[]>;
  release_url: string;
}

interface UpdateConfig {
  android: PlatformUpdateConfig;
  ios: PlatformUpdateConfig;
}

const UPDATE_CONFIG_URL = 'https://raw.githubusercontent.com/BlackHatDevX/openspot-config/refs/heads/main/update-mobile.json';

interface MusicPlayerContextType {
  musicQueue: ReturnType<typeof useMusicQueue>;
  isPlaying: boolean;
  currentTrack: Track | null;
  handleTrackSelect: (track: Track, trackList?: Track[], startIndex?: number) => void;
  handleQueueTrackSelect: (track: Track, index: number) => void;
  handlePlayingStateChange: (playing: boolean) => void;
  toggleQueue: () => void;
  setPendingAutoPlay: () => void;
}

export const MusicPlayerContext = createContext<MusicPlayerContextType>({
  musicQueue: {} as ReturnType<typeof useMusicQueue>,
  isPlaying: false,
  currentTrack: null,
  handleTrackSelect: () => {},
  handleQueueTrackSelect: () => {},
  handlePlayingStateChange: () => {},
  toggleQueue: () => {},
  setPendingAutoPlay: () => {},
});

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== 'light';
  const musicQueue = useMusicQueue();
  const { getLikedSongsAsTrack } = useLikedSongs();
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const pendingPlayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const { isOffline } = useConnectivity();
  const pathname = usePathname();
  const { isProviderDisabled } = useApiStatus();
  const { toastMessage, toastType, showToast } = useToast();

  const tabTheme = useMemo(
    () => ({
      background: isDark ? 'rgba(18,18,18,0.97)' : '#fffaf2',
      border: isDark ? '#282828' : '#e4d5c5',
      active: isDark ? '#FFFFFF' : '#167c3a',
      inactive: isDark ? '#B3B3B3' : '#7a6251',
      safeArea: isDark ? '#050505' : '#f5efe6',
    }),
    [isDark]
  );

  const [updateConfig, setUpdateConfig] = useState<UpdateConfig | null>(null);
  const [showForceUpdate, setShowForceUpdate] = useState(false);
  const currentVersion = Constants.expoConfig?.version ?? '3.1.5';

  const compareVersions = (v1: string, v2: string): number => {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const a = parts1[i] || 0;
      const b = parts2[i] || 0;
      if (a > b) return 1;
      if (a < b) return -1;
    }
    return 0;
  };

  const platformUpdateConfig = updateConfig
    ? (Platform.OS === 'ios' ? updateConfig.ios : updateConfig.android)
    : null;

  useEffect(() => {
    const checkUpdateOnStart = async () => {
      try {
        const res = await fetch(UPDATE_CONFIG_URL);
        const data: UpdateConfig = await res.json();
        setUpdateConfig(data);

        const platformConfig = Platform.OS === 'ios' ? data.ios : data.android;

        const isSupported = compareVersions(currentVersion, platformConfig.min_supported_version) >= 0;
        const hasUpdate = compareVersions(platformConfig.latest_version, currentVersion) > 0;

        if (!isSupported || (platformConfig.force_update && hasUpdate)) {
          setShowForceUpdate(true);
        }
      } catch (error) {
        console.error('Auto update check failed:', error);
      }
    };
    void checkUpdateOnStart();
  }, [currentVersion]);

  const pendingAutoPlayRef = useRef(false);

  const setPendingAutoPlay = () => {
    pendingAutoPlayRef.current = true;
  };

  const currentTrack = useMemo(
    () => musicQueue.tracks[musicQueue.currentIndex] ?? null,
    [musicQueue.tracks, musicQueue.currentIndex]
  );

  const handleTrackSelect = (track: Track, trackList?: Track[], startIndex?: number) => {
    const trackProvider = track.provider || 'saavn';
    if (isProviderDisabled(trackProvider as 'saavn' | 'ytmusic')) {
      showToast('Currently API is down. Please use Saavn.', 'error');
      return;
    }

    if (pendingPlayTimeoutRef.current) {
      clearTimeout(pendingPlayTimeoutRef.current);
      pendingPlayTimeoutRef.current = null;
    }

    const isSameTrack = currentTrack?.id === track.id;
    const isSameQueue = trackList
      ? trackList.length === musicQueue.tracks.length &&
        trackList[startIndex ?? 0]?.id === track.id &&
        musicQueue.currentIndex === (startIndex ?? 0)
      : true;

    if (isSameTrack && isSameQueue) {
      pendingAutoPlayRef.current = !isPlaying;
      setIsPlaying(prev => !prev);
      return;
    }


    setIsPlaying(false);

    pendingAutoPlayRef.current = true;

    if (trackList && startIndex !== undefined) {
      musicQueue.setQueueTracks(trackList, startIndex);
    } else {
      musicQueue.setQueueTracks([track], 0);
    }

    setIsPlaying(true);
  };

  const handleQueueTrackSelect = (track: Track, index: number) => {
    const trackProvider = track.provider || 'saavn';
    if (isProviderDisabled(trackProvider as 'saavn' | 'ytmusic')) {
      showToast('Currently API is down. Please use Saavn.', 'error');
      return;
    }

    const isSameTrack = currentTrack?.id === track.id;
    if (isSameTrack) {
      setIsPlaying(prev => !prev);
      return;
    }
    setIsPlaying(false);
    pendingAutoPlayRef.current = true;
    musicQueue.setCurrentIndex(index);
    setIsPlaying(true);
  };

  const handlePlayingStateChange = (playing: boolean) => {
    setIsPlaying(playing);
  };

  const toggleQueue = () => {
    setIsQueueOpen(prev => !prev);
  };

  const closeQueue = () => {
    setIsQueueOpen(false);
  };

  const handleSmartQueueEnded = async () => {
    try {
      const recent = await MusicAPI.getRecentlyPlayed();
      const liked = getLikedSongsAsTrack();
      const seedTracks = [...liked, ...recent];
      const seeds = Array.from(new Set(seedTracks.map((t) => t.artist).filter((v) => Boolean(v && v.trim())))).slice(0, 4);
      if (!seeds.length) { setIsPlaying(false); return; }
      const candidates = await DiscoveryRecommendations.getCandidates(seeds);
      const ranked = await YuviSmartRadio.rank(candidates, recent, liked, 25);
      if (!ranked.length) { setIsPlaying(false); return; }
      musicQueue.setQueueTracks(ranked, 0);
      pendingAutoPlayRef.current = true;
      setIsPlaying(true);
    } catch (error) {
      console.warn('[YUVI Radio] Auto-DJ could not build queue:', error);
      setIsPlaying(false);
    }
  };

  return (
    <MusicPlayerContext.Provider
      value={{
        musicQueue,
        isPlaying,
        currentTrack,
        handleTrackSelect,
        handleQueueTrackSelect,
        handlePlayingStateChange,
        toggleQueue,
        setPendingAutoPlay,
      }}
    >
      <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: tabTheme.safeArea }}>
        <View style={{ flex: 1, position: 'relative' }}>
          {isOffline && !pathname?.includes('/downloads') && <OfflineBanner />}
          <Tabs
            screenOptions={{
              tabBarActiveTintColor: tabTheme.active,
              tabBarInactiveTintColor: tabTheme.inactive,
              headerShown: false,
              tabBarButton: HapticTab,
              tabBarBackground: TabBarBackground,
              tabBarStyle: {
                backgroundColor: tabTheme.background,
                borderTopWidth: 0,
                elevation: 0,
                paddingTop: 6,
                height: 54 + Math.max(insets.bottom, 8),
                paddingBottom: Math.max(insets.bottom, 8),
              },
              tabBarLabelStyle: { fontSize: 11, fontWeight: '600', paddingBottom: 0 },
            }}
          >
            <Tabs.Screen
              name="index"
              options={{
                title: 'Home',
                tabBarIcon: ({ color, focused }) => <Home size={24} color={color} fill={focused ? color : 'transparent'} />,
              }}
            />
            <Tabs.Screen
              name="search"
              options={{
                title: 'Search',
                tabBarIcon: ({ color, focused }) => <Search size={24} color={color} strokeWidth={focused ? 2.8 : 2} />,
              }}
            />
            <Tabs.Screen
              name="library"
              options={{
                title: 'Your Library',
                tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? "albums" : "albums-outline"} size={24} color={color} />,
              }}
            />
            <Tabs.Screen
              name="downloads"
              options={{ href: null }}
            />
            <Tabs.Screen
              name="settings"
              options={{ href: null }}
            />
            <Tabs.Screen
              name="media/[type]/[id]"
              options={{ href: null }}
            />
          </Tabs>

          {isQueueOpen && (
            <QueueDisplay
              isOpen={isQueueOpen}
              onClose={closeQueue}
              musicQueue={musicQueue}
              onTrackSelect={handleQueueTrackSelect}
              currentTrack={currentTrack}
            />
          )}

          {currentTrack && (
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 50 + insets.bottom,
                zIndex: 100,
              }}
            >
              <Player
                track={currentTrack}
                isPlaying={isPlaying}
                onPlayingChange={handlePlayingStateChange}
                musicQueue={musicQueue}
                onQueueToggle={toggleQueue}
                pendingAutoPlayRef={pendingAutoPlayRef}
                showToast={showToast}
                onSmartQueueEnded={handleSmartQueueEnded}
              />
            </View>
          )}
        </View>

        {/* Force Update Modal */}
        <Modal visible={showForceUpdate} transparent animationType="fade">
          <View style={styles.forceUpdateOverlay}>
            <View style={[styles.forceUpdateCard, { backgroundColor: isDark ? '#121212' : '#fffaf2', borderColor: isDark ? '#272727' : '#e4d5c5' }]}>
              <Ionicons name="warning" size={48} color="#ff4444" style={{ alignSelf: 'center', marginBottom: 12 }} />
              <Text style={[styles.forceUpdateTitle, { color: isDark ? '#fff' : '#2d2219' }]}>
                {platformUpdateConfig && compareVersions(currentVersion, platformUpdateConfig.min_supported_version) < 0
                  ? 'Update Required'
                  : 'Update Available'}
              </Text>
              <Text style={[styles.forceUpdateText, { color: isDark ? '#a9a9a9' : '#7a6251' }]}>
                {platformUpdateConfig && compareVersions(currentVersion, platformUpdateConfig.min_supported_version) < 0
                  ? `Your version (v${currentVersion}) is no longer supported. Minimum required: v${platformUpdateConfig.min_supported_version}`
                  : `A new version (v${platformUpdateConfig?.latest_version}) is available. Please update to continue.`}
              </Text>
              {platformUpdateConfig?.changelog && platformUpdateConfig.changelog[platformUpdateConfig.latest_version] && (
                <ScrollView style={[styles.changelogBox, { backgroundColor: isDark ? '#1b1b1b' : '#efe4d6' }]}>
                  <Text style={[styles.changelogTitle, { color: isDark ? '#fff' : '#2d2219' }]}>What&apos;s New:</Text>
                  {platformUpdateConfig.changelog[platformUpdateConfig.latest_version].map((item, idx) => (
                    <Text key={idx} style={[styles.changelogItem, { color: isDark ? '#a9a9a9' : '#7a6251' }]}>
                      • {item}
                    </Text>
                  ))}
                </ScrollView>
              )}
              <TouchableOpacity
                style={[styles.updateButton, { backgroundColor: '#ff4444' }]}
                onPress={() => Linking.openURL(platformUpdateConfig?.release_url || 'https://github.com/BlackHatDevX/openspot-music-app/releases')}
              >
                <Text style={styles.updateButtonText}>Update Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {toastMessage && (
          <View style={[styles.toastContainer, { backgroundColor: toastType === 'error' ? '#ff4444' : '#1DB954' }]}>
            <Ionicons name={toastType === 'error' ? 'alert-circle' : 'checkmark-circle'} size={20} color="#fff" style={styles.toastIcon} />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        )}
      </SafeAreaView>
    </MusicPlayerContext.Provider>
  );
}

const styles = StyleSheet.create({
  forceUpdateOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  forceUpdateCard: {
    width: '90%',
    maxHeight: '70%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  forceUpdateTitle: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  forceUpdateText: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  changelogBox: {
    width: '100%',
    maxHeight: 150,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  changelogTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  changelogItem: {
    fontSize: 13,
    marginBottom: 4,
    lineHeight: 18,
  },
  updateButton: {
    width: '100%',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  updateButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  toastContainer: {
    position: 'absolute',
    top: 65,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 100,
  },
  toastIcon: {
    marginRight: 10,
  },
  toastText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    flex: 1,
  },
});