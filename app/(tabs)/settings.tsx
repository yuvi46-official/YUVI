import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  ScrollView,
  ActivityIndicator,
  Modal,
  FlatList,
  Share,
  Platform,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Music2, Palette, Sparkles, Info, ChevronDown, Share2, RefreshCw, Globe2 } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';

import { useColorScheme } from '@/hooks/useColorScheme';
import { ThemeMode, useThemeMode } from '@/hooks/theme-mode';
import { useApiStatus } from '@/hooks/useApiStatus';
import { useToast } from '@/hooks/useToast';
const CURRENT_VERSION = '3.1.5';
const GITHUB_URL = 'https://github.com/yuvi46-official';
const UPDATE_CONFIG_URL = 'https://raw.githubusercontent.com/yuvi46-official/YUVI/main/update-mobile.json';
const KWORD_URL = 'https://kworb.net/spotify/';
const REGION_OVERRIDE_KEY = 'openspot_region_override_v1';
const REGION_URL_MAP_KEY = 'openspot_region_url_map_v1';
const REGION_URL_MAP_TIMESTAMP_KEY = 'openspot_region_url_map_ts_v1';
const REGION_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LANGUAGE_KEY = 'openspot_language_v1';
const PROVIDER_KEY = 'openspot_provider_v1';
const TRENDING_ENABLED_KEY = 'openspot_trending_enabled_v1';
const ROTATING_COVER_KEY = 'openspot_rotating_cover_v1';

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

export default function SettingsScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== 'light';
  const { mode, setMode } = useThemeMode();
  const { t, i18n } = useTranslation();
  const router = useRouter();

  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [region, setRegion] = useState<string>('auto');
  const [regionOptions, setRegionOptions] = useState<string[]>(['auto']);
  const [language, setLanguage] = useState<string>('en');
  const [provider, setProvider] = useState<string>('saavn');
  const [trendingEnabled, setTrendingEnabled] = useState<boolean>(true);
  const [rotatingCover, setRotatingCover] = useState<boolean>(true);
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [isRegionModalOpen, setIsRegionModalOpen] = useState(false);
  const [updateConfig, setUpdateConfig] = useState<UpdateConfig | null>(null);
  const [showForceUpdate, setShowForceUpdate] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showBetaWarning, setShowBetaWarning] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<string | null>(null);
  const { isProviderDisabled } = useApiStatus();
  const { toastMessage, toastType, showToast } = useToast();

  const currentVersion = Constants.expoConfig?.version ?? CURRENT_VERSION;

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

  const isVersionSupported = platformUpdateConfig
    ? compareVersions(currentVersion, platformUpdateConfig.min_supported_version) >= 0
    : true;

  const updateAvailable = platformUpdateConfig
    ? compareVersions(platformUpdateConfig.latest_version, currentVersion) > 0
    : false;

  const theme = useMemo(
    () => ({
      background: isDark ? '#121212' : '#f5efe6',
      surface: isDark ? '#181818' : '#fffaf2',
      surfaceElevated: isDark ? '#242424' : '#efe4d6',
      textPrimary: isDark ? '#FFFFFF' : '#2d2219',
      textSecondary: isDark ? '#B3B3B3' : '#7a6251',
      border: isDark ? '#282828' : '#e4d5c5',
      accent: isDark ? '#1DB954' : '#167c3a',
    }),
    [isDark]
  );

  const modeOptions: { label: string; value: ThemeMode }[] = [
    { label: 'Light', value: 'light' },
    { label: 'Dark', value: 'dark' },
    { label: 'Auto', value: 'auto' },
  ];

  const languageOptions: { label: string; value: string; nativeLabel: string }[] = [
    { label: 'English', value: 'en', nativeLabel: 'English' },
    { label: 'Hindi', value: 'hi', nativeLabel: 'Hindi' },
    { label: 'Spanish', value: 'es', nativeLabel: 'Espanol' },
    { label: 'Chinese', value: 'zh', nativeLabel: 'Zhongwen' },
    { label: 'German', value: 'de', nativeLabel: 'Deutsch' },
    { label: 'French', value: 'fr', nativeLabel: 'Francais' },
    { label: 'Russian', value: 'ru', nativeLabel: 'Russkiy' },
    { label: 'Hebrew', value: 'he', nativeLabel: 'Ivrit' },
    { label: 'Turkish', value: 'tr', nativeLabel: 'Türkçe' },
    { label: 'Korean', value: 'ko', nativeLabel: '한국어' },
  ];

  const providerOptions: { label: string; value: string }[] = [
    { label: 'Saavn', value: 'saavn' },
    { label: 'YouTube (Beta)', value: 'ytmusic' },
  ];

  const loadRegionOptions = async () => {
    try {
      const response = await fetch(KWORD_URL);
      const html = await response.text();
      const regionMap: Record<string, string> = {};
      const regex = /<tr><td class="mp text">([^<]+)<\/td>\s*<td class="mp text">[\s\S]*?<a href="([^"]+)">Weekly<\/a>/g;
      let match;
      while ((match = regex.exec(html)) !== null) {
        const name = match[1].trim();
        const url = `https://kworb.net/spotify/${match[2]}`;
        regionMap[name] = url;
      }
      await AsyncStorage.setItem(REGION_URL_MAP_KEY, JSON.stringify(regionMap));
      await AsyncStorage.setItem(REGION_URL_MAP_TIMESTAMP_KEY, Date.now().toString());
      const mergedOptions = ['auto', ...Object.keys(regionMap)];
      setRegionOptions(mergedOptions);
      setRegion((current) => (mergedOptions.includes(current) ? current : 'auto'));
    } catch (error) {
      console.error('Failed to load supported regions:', error);
    }
  };

  const checkForUpdates = useCallback(async () => {
    setIsCheckingUpdate(true);
    try {
      const res = await fetch(UPDATE_CONFIG_URL);
      const data: UpdateConfig = await res.json();
      setUpdateConfig(data);

      const platformConfig = Platform.OS === 'ios' ? data.ios : data.android;
      setLatestVersion(platformConfig.latest_version);

      const isSupported = compareVersions(currentVersion, platformConfig.min_supported_version) >= 0;
      const hasUpdate = compareVersions(platformConfig.latest_version, currentVersion) > 0;

      if (!isSupported || (platformConfig.force_update && hasUpdate)) {
        setShowForceUpdate(true);
      }
    } catch (error) {
      console.error('Update check failed:', error);
    } finally {
      setIsCheckingUpdate(false);
    }
  }, [currentVersion]);

  useEffect(() => {
    let isMounted = true;

    const loadAllSettings = async () => {
      try {
        const [storedRegion, storedLanguage, storedProvider, storedTrending, storedRotating, cachedMap] = await Promise.all([
          AsyncStorage.getItem(REGION_OVERRIDE_KEY),
          AsyncStorage.getItem(LANGUAGE_KEY),
          AsyncStorage.getItem(PROVIDER_KEY),
          AsyncStorage.getItem(TRENDING_ENABLED_KEY),
          AsyncStorage.getItem(ROTATING_COVER_KEY),
          AsyncStorage.getItem(REGION_URL_MAP_KEY),
        ]);

        if (!isMounted) return;

        if (storedRegion && storedRegion.trim()) setRegion(storedRegion);
        if (storedLanguage && storedLanguage.trim()) {
          setLanguage(storedLanguage);
          await i18n.changeLanguage(storedLanguage);
        }
        if (storedProvider && storedProvider.trim()) setProvider(storedProvider);
        if (storedTrending !== null) setTrendingEnabled(storedTrending === 'true');
        if (storedRotating !== null) setRotatingCover(storedRotating === 'true');

        if (cachedMap) {
          const parsed = JSON.parse(cachedMap);
          const merged = ['auto', ...Object.keys(parsed)];
          setRegionOptions(merged);
          setRegion((current) => (merged.includes(current) ? current : 'auto'));
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
      }

      if (isMounted) {
        await refreshRegionOptionsIfStale();
        void checkForUpdates();
      }
    };

    void loadAllSettings();

    return () => {
      isMounted = false;
    };
  }, [i18n, checkForUpdates]);

  const handleRegionChange = async (nextRegion: string) => {
    setRegion(nextRegion);
    try {
      await AsyncStorage.setItem(REGION_OVERRIDE_KEY, nextRegion);
    } catch (error) {
      console.error('Failed to save region setting:', error);
    }
  };

  const refreshRegionOptionsIfStale = async () => {
    try {
      const timestamp = await AsyncStorage.getItem(REGION_URL_MAP_TIMESTAMP_KEY);
      if (!timestamp || Date.now() - parseInt(timestamp, 10) > REGION_CACHE_TTL_MS) {
        await loadRegionOptions();
      }
    } catch {
      await loadRegionOptions();
    }
  };

  const handleLanguageChange = async (nextLanguage: string) => {
    setLanguage(nextLanguage);
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, nextLanguage);
      await i18n.changeLanguage(nextLanguage);
    } catch (error) {
      console.error('Failed to save language setting:', error);
    }
  };

  const handleProviderChange = async (nextProvider: string) => {
    if (isProviderDisabled(nextProvider as 'saavn' | 'ytmusic')) {
      showToast('Currently API is down. Please use Saavn.', 'error');
      return;
    }

    if (nextProvider === 'ytmusic' && provider !== 'ytmusic') {
      setPendingProvider(nextProvider);
      setShowBetaWarning(true);
      return;
    }

    setProvider(nextProvider);
    try {
      await AsyncStorage.setItem(PROVIDER_KEY, nextProvider);
    } catch (error) {
      console.error('Failed to save provider setting:', error);
    }
  };

  const handleBetaWarningProceed = async () => {
    if (pendingProvider) {
      setProvider(pendingProvider);
      try {
        await AsyncStorage.setItem(PROVIDER_KEY, pendingProvider);
      } catch (error) {
        console.error('Failed to save provider setting:', error);
      }
    }
    setShowBetaWarning(false);
    setPendingProvider(null);
  };

  const handleBetaWarningBack = () => {
    setShowBetaWarning(false);
    setPendingProvider(null);
  };

  const handleTrendingToggle = async (enabled: boolean) => {
    setTrendingEnabled(enabled);
    try {
      await AsyncStorage.setItem(TRENDING_ENABLED_KEY, String(enabled));
    } catch (error) {
      console.error('Failed to save trending setting:', error);
    }
  };

  const handleRotatingCoverToggle = async (enabled: boolean) => {
    setRotatingCover(enabled);
    try {
      await AsyncStorage.setItem(ROTATING_COVER_KEY, String(enabled));
    } catch (error) {
      console.error('Failed to save rotating cover setting:', error);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <Image source={require('@/assets/images/notification-icon.png')} style={{ width: 52, height: 52, tintColor: theme.accent }} />
          <View style={styles.settingCopy}>
            <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>YUVI</Text>
            <Text style={[styles.brandSubtitle, { color: theme.textSecondary }]}>Your music, your space</Text>
          </View>
          <Text style={[styles.versionBadge, { color: theme.textSecondary }]}>v{currentVersion}</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.settingDescription, { color: theme.textSecondary, marginLeft: 4, marginBottom: 5 }]}>Appearance</Text>
          <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.singleSettingRow, styles.rowDivider, { borderBottomColor: theme.border }]}>
              <View style={styles.inlineSettingLabel}>
                <Ionicons name="color-palette-outline" size={18} color={theme.accent} />
                <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>{t('settings.theme')}</Text>
              </View>
              <View style={[styles.inlineSegment, { backgroundColor: theme.surfaceElevated }]}>
                {modeOptions.map((option) => (
                  <TouchableOpacity key={option.value} style={[styles.inlineSegmentButton, mode === option.value && { backgroundColor: theme.accent }]} onPress={() => setMode(option.value)}>
                    <Text style={[styles.inlineSegmentText, { color: mode === option.value ? '#fff' : theme.textSecondary }]}>{option.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <TouchableOpacity style={styles.singleSettingRow} onPress={() => setIsLanguageModalOpen(true)} activeOpacity={0.75}>
              <View style={styles.inlineSettingLabel}>
                <Ionicons name="language-outline" size={18} color={theme.accent} />
                <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>{t('settings.language')}</Text>
              </View>
              <View style={[styles.languagePill, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Text style={[styles.compactSelectText, { color: theme.accent }]}>{language.toUpperCase()}</Text>
                <Text style={[styles.compactSelectText, { color: theme.textPrimary }]}>{languageOptions.find((o) => o.value === language)?.label || 'English'} ›</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.settingDescription, { color: theme.textSecondary, marginLeft: 4, marginBottom: 5 }]}>Playback</Text>
          <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {[
              { icon: 'disc-outline' as const, label: t('settings.rotating_cover'), on: rotatingCover, toggle: handleRotatingCoverToggle },
              { icon: 'trending-up-outline' as const, label: t('settings.trending'), on: trendingEnabled, toggle: handleTrendingToggle },
            ].map((row) => (
              <View key={row.icon} style={[styles.singleSettingRow, styles.rowDivider, { borderBottomColor: theme.border }]}>
                <View style={styles.inlineSettingLabel}>
                  <Ionicons name={row.icon} size={18} color={theme.accent} />
                  <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>{row.label}</Text>
                </View>
                <TouchableOpacity style={[styles.toggleTrack, { backgroundColor: row.on ? theme.accent : theme.surfaceElevated }]} onPress={() => row.toggle(!row.on)} activeOpacity={0.8}>
                  <View style={[styles.toggleThumb, row.on && styles.toggleThumbOn]} />
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity style={[styles.singleSettingRow, { opacity: trendingEnabled ? 1 : 0.5 }]} onPress={async () => { await refreshRegionOptionsIfStale(); setIsRegionModalOpen(true); }} activeOpacity={0.75}>
              <View style={styles.inlineSettingLabel}>
                <Ionicons name="location-outline" size={18} color={theme.accent} />
                <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>Region</Text>
              </View>
              <View style={[styles.languagePill, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                <Text style={[styles.compactSelectText, { color: theme.accent }]}>{region === 'auto' ? t('settings.auto') : region.split(' ').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')} ›</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.settingDescription, { color: theme.textSecondary, marginLeft: 4, marginBottom: 5 }]}>Account and about</Text>
          <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <TouchableOpacity style={[styles.singleSettingRow, styles.rowDivider, { borderBottomColor: theme.border }]} onPress={() => router.push('/account' as any)} activeOpacity={0.75}>
              <View style={styles.inlineSettingLabel}>
                <Ionicons name="cloud-outline" size={18} color={theme.accent} />
                <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>Cloud sync</Text>
              </View>
              <Text style={[styles.compactSelectText, { color: theme.textSecondary }]}>Set up ›</Text>
            </TouchableOpacity>
            <View style={styles.aboutCompactRow}>
              <Ionicons name="information-circle-outline" size={18} color={theme.accent} />
              <View style={styles.aboutCompactCopy}>
                <Text style={[styles.settingTitle, { color: theme.textPrimary }]}>About</Text>
                <Text numberOfLines={1} style={[styles.settingDescription, { color: updateAvailable ? theme.accent : theme.textSecondary }]}>
                  {latestVersion ? (updateAvailable ? `Update available · v${latestVersion}` : 'Up to date') : 'Check for the latest version'}
                </Text>
              </View>
              <TouchableOpacity style={[styles.aboutAction, { backgroundColor: theme.surfaceElevated }]} onPress={checkForUpdates} accessibilityLabel="Check for updates">
                {isCheckingUpdate ? <ActivityIndicator size="small" color={theme.accent} /> : <Ionicons name="refresh" size={17} color={theme.accent} />}
              </TouchableOpacity>
              {platformUpdateConfig && <TouchableOpacity style={[styles.aboutAction, { backgroundColor: theme.surfaceElevated }]} onPress={() => setShowChangelog(true)} accessibilityLabel="Changelog">
                <Ionicons name="list-outline" size={17} color={theme.textSecondary} />
              </TouchableOpacity>}
              <TouchableOpacity style={[styles.aboutAction, { backgroundColor: theme.accent }]} onPress={async () => {
                const shareUrl = platformUpdateConfig?.release_url || 'https://github.com/yuvi46-official/YUVI/releases/latest';
                try { await Share.share({ message: `${t('settings.share_message')}\n\n${shareUrl}` }); } catch { /* cancelled */ }
              }} accessibilityLabel={t('settings.share_app')}>
                <Ionicons name="share-social-outline" size={17} color="#fff" />
              </TouchableOpacity>
            </View>
            {!isVersionSupported && <Text style={[styles.cardText, { color: '#ff4444', marginTop: 7 }]}>Your version is no longer supported. Please update to continue.</Text>}
            {updateAvailable && platformUpdateConfig && <TouchableOpacity style={[styles.updateNowCompact, { backgroundColor: '#ff4444' }]} onPress={() => Linking.openURL(platformUpdateConfig.release_url)}><Text style={styles.primaryButtonText}>Update Now</Text></TouchableOpacity>}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={isLanguageModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLanguageModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.languageModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary, marginBottom: 12 }]}>{t('settings.language')}</Text>
            <FlatList
              data={languageOptions}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => {
                const active = language === item.value;
                return (
                  <TouchableOpacity
                    style={[
                      styles.languageOptionRow,
                      { borderColor: theme.border, backgroundColor: theme.surfaceElevated },
                      active && { borderColor: theme.accent },
                    ]}
                    onPress={() => {
                      void handleLanguageChange(item.value);
                      setIsLanguageModalOpen(false);
                    }}
                  >
                    <View>
                      <Text style={[styles.languageOptionTitle, { color: theme.textPrimary }]}>{item.label}</Text>
                      <Text style={[styles.languageOptionSubtitle, { color: theme.textSecondary }]}>{item.nativeLabel}</Text>
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={18} color={theme.accent} />}
                  </TouchableOpacity>
                );
              }}
              ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            />
            <TouchableOpacity style={styles.cancelButtonRow} onPress={() => setIsLanguageModalOpen(false)}>
              <Text style={{ color: theme.textPrimary, fontSize: 15 }}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Force Update Modal */}
            <Modal
        visible={isRegionModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRegionModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.languageModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary, marginBottom: 12 }]}>{t('settings.region')}</Text>
            <FlatList
              data={regionOptions}
              keyExtractor={(item) => item}
              renderItem={({ item }) => {
                const active = region === item;
                const label = item === 'auto' ? t('settings.auto') : item;
                return (
                  <TouchableOpacity
                    style={[
                      styles.languageOptionRow,
                      { borderColor: theme.border, backgroundColor: theme.surfaceElevated },
                      active && { borderColor: theme.accent },
                    ]}
                    onPress={() => {
                      handleRegionChange(item);
                      setIsRegionModalOpen(false);
                    }}
                  >
                    <View>
                      <Text style={[styles.languageOptionTitle, { color: theme.textPrimary }]}>{label}</Text>
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={18} color={theme.accent} />}
                  </TouchableOpacity>
                );
              }}
              ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            />
            <TouchableOpacity style={styles.cancelButtonRow} onPress={() => setIsRegionModalOpen(false)}>
              <Text style={{ color: theme.textPrimary, fontSize: 15 }}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showForceUpdate} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.updateModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="warning" size={48} color="#ff4444" style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary, textAlign: 'center', fontSize: 18 }]}>
              {!isVersionSupported ? 'Update Required' : 'Update Available'}
            </Text>
            <Text style={[styles.cardText, { color: theme.textSecondary, textAlign: 'center', marginBottom: 16 }]}>
              {!isVersionSupported
                ? `Your version (v${currentVersion}) is no longer supported. Minimum required: v${platformUpdateConfig?.min_supported_version}`
                : `A new version (v${platformUpdateConfig?.latest_version}) is available. Please update to continue.`}
            </Text>
            {platformUpdateConfig?.changelog && platformUpdateConfig.changelog[platformUpdateConfig.latest_version] && (
              <View style={[styles.changelogBox, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={[styles.changelogTitle, { color: theme.textPrimary }]}>What&apos;s New:</Text>
                {platformUpdateConfig.changelog[platformUpdateConfig.latest_version].map((item, idx) => (
                  <Text key={idx} style={[styles.changelogItem, { color: theme.textSecondary }]}>
                    • {item}
                  </Text>
                ))}
              </View>
            )}
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: '#ff4444', marginTop: 16 }]}
              onPress={() => Linking.openURL(platformUpdateConfig?.release_url || '')}
            >
              <Text style={styles.primaryButtonText}>Update Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Changelog Modal */}
      <Modal visible={showChangelog} transparent animationType="fade" onRequestClose={() => setShowChangelog(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.changelogModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.cardTitle, { color: theme.textPrimary, marginBottom: 12 }]}>Changelog</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {platformUpdateConfig?.changelog && Object.entries(platformUpdateConfig.changelog)
                .sort(([a], [b]) => compareVersions(b, a))
                .map(([version, items]) => (
                  <View key={version} style={styles.changelogVersion}>
                    <Text style={[styles.changelogVersionTitle, { color: theme.textPrimary }]}>v{version}</Text>
                    {items.map((item, idx) => (
                      <Text key={idx} style={[styles.changelogItem, { color: theme.textSecondary }]}>
                        • {item}
                      </Text>
                    ))}
                  </View>
                ))}
            </ScrollView>
            <TouchableOpacity style={styles.cancelButtonRow} onPress={() => setShowChangelog(false)}>
              <Text style={{ color: theme.textPrimary, fontSize: 15 }}>{t('common.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Beta Warning Modal */}
      <Modal visible={showBetaWarning} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.betaWarningCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="warning" size={48} color={theme.accent} style={{ alignSelf: 'center', marginBottom: 12 }} />
            <Text style={[styles.cardTitle, { color: theme.textPrimary, textAlign: 'center', fontSize: 18 }]}>
              {t('settings.beta_warning_title')}
            </Text>
            <Text style={[styles.cardText, { color: theme.textSecondary, textAlign: 'center', marginBottom: 16 }]}>
              {t('settings.beta_warning_description')}
            </Text>
            <View style={styles.betaButtonRow}>
              <TouchableOpacity
                style={[styles.secondaryButton, { borderColor: theme.border, flex: 1, marginRight: 8 }]}
                onPress={handleBetaWarningBack}
              >
                <Text style={[styles.secondaryButtonText, { color: theme.textPrimary }]}>{t('settings.back')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButton, { backgroundColor: theme.accent, flex: 1 }]}
                onPress={handleBetaWarningProceed}
              >
                <Text style={styles.primaryButtonText}>{t('settings.proceed')}</Text>
              </TouchableOpacity>
            </View>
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 15, paddingTop: 8, paddingBottom: 112 },
  pageHeader: { height: 38, justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 21, fontWeight: '800', letterSpacing: -0.45 },
  brandCard: { minHeight: 66, flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingHorizontal: 13, marginBottom: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(128,128,128,0.22)' },
  brandIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  brandCopy: { flex: 1 },
  brandTitle: { fontSize: 16, fontWeight: '900', letterSpacing: 1.8 },
  brandSubtitle: { fontSize: 10, marginTop: 2 },
  versionBadge: { fontSize: 10, fontWeight: '700' },
  section: { marginTop: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, alignSelf: 'flex-start', backgroundColor: 'rgba(128,128,128,0.09)' },
  sectionTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.05 },
  sectionCard: { borderRadius: 15, paddingHorizontal: 12, paddingVertical: 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  sectionIntro: { paddingTop: 7, paddingBottom: 6 },
  singleSettingRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7, gap: 10 },
  inlineSettingLabel: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  inlineSegment: { flexDirection: 'row', alignItems: 'center', padding: 3, borderRadius: 11, gap: 2 },
  inlineSegmentButton: { minWidth: 49, height: 31, paddingHorizontal: 9, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  inlineSegmentText: { fontSize: 11, fontWeight: '800' },
  languagePill: { minHeight: 35, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  aboutCompactRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 8 },
  aboutVersionMark: { width: 35, height: 35, borderRadius: 11, backgroundColor: 'rgba(29,185,84,0.12)', alignItems: 'center', justifyContent: 'center' },
  aboutCompactCopy: { flex: 1, minWidth: 0 },
  aboutAction: { width: 35, height: 35, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  updateNowCompact: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 13, paddingVertical: 8, marginBottom: 8 },
  settingRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth },
  settingCopy: { flex: 1, paddingRight: 12 },
  cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  settingTitle: { fontSize: 13, fontWeight: '700' },
  settingDescription: { fontSize: 10, marginTop: 2, lineHeight: 14 },
  segmentRow: { flexDirection: 'row', gap: 7, marginBottom: 6 },
  segmentButton: { flex: 1, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', minHeight: 35 },
  segmentText: { fontSize: 12, fontWeight: '800' },
  compactSelect: { minHeight: 33, borderRadius: 9, paddingHorizontal: 9, flexDirection: 'row', alignItems: 'center', gap: 6 },
  compactSelectText: { fontSize: 11, fontWeight: '700' },
  dropdownButton: { minHeight: 39, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dropdownButtonText: { fontSize: 12, fontWeight: '700', marginLeft: 7 },
  selectLabelRow: { flexDirection: 'row', alignItems: 'center' },
  toggleTrack: { width: 42, height: 24, borderRadius: 13, padding: 2, justifyContent: 'center' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleThumbOn: { alignSelf: 'flex-end' },
  aboutHeader: { minHeight: 54, flexDirection: 'row', alignItems: 'center' },
  versionIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  cardText: { fontSize: 13, marginBottom: 4, lineHeight: 18 },
  primaryButton: { marginTop: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minHeight: 42, paddingHorizontal: 16 },
  primaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  secondaryButton: { marginTop: 8, borderRadius: 10, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderWidth: 1 },
  secondaryButtonText: { fontSize: 13, fontWeight: '700' },
  versionButtonsRow: { flexDirection: 'row', marginTop: 8 },
  shareSection: { marginTop: 11, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  shareHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shareTitle: { fontSize: 14, fontWeight: '800', marginBottom: 6 },
  shareText: { fontSize: 11, lineHeight: 15, marginBottom: 7 },
  shareButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  shareButtonIcon: { marginRight: 8 },
  shareButtonText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  languageModalCard: { width: '88%', maxHeight: '70%', borderWidth: 1, borderRadius: 14, padding: 14 },
  languageOptionRow: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  languageOptionTitle: { fontSize: 14, fontWeight: '700' },
  languageOptionSubtitle: { fontSize: 12, marginTop: 2 },
  cancelButtonRow: { alignItems: 'center', marginTop: 12, paddingVertical: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.62)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  linkText: { fontSize: 14, fontWeight: '500' },
  footer: { alignItems: 'center', marginTop: 8, marginBottom: 16 },
  updateModalCard: { width: '90%', maxHeight: '80%', borderWidth: 1, borderRadius: 14, padding: 20 },
  changelogModalCard: { width: '90%', maxHeight: '70%', borderWidth: 1, borderRadius: 14, padding: 14 },
  changelogBox: { borderRadius: 10, padding: 12, marginTop: 8 },
  changelogTitle: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  changelogVersion: { marginBottom: 16 },
  changelogVersionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 6 },
  changelogItem: { fontSize: 13, marginLeft: 8, marginBottom: 4, lineHeight: 18 },
  toastContainer: { position: 'absolute', top: 65, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  toastIcon: { marginRight: 10 },
  toastText: { color: '#fff', fontSize: 14, fontWeight: '600', flex: 1 },
  betaWarningCard: { width: '90%', borderRadius: 14, borderWidth: 1, padding: 20, alignItems: 'center' },
  betaLinkRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  betaLinkText: { fontSize: 14, fontWeight: '700', marginRight: 4 },
  betaButtonRow: { flexDirection: 'row', width: '100%' },
  socialButtonsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 8 },
  socialButton: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(0,0,0,0.05)', alignItems: 'center', justifyContent: 'center' },
  updateButtonsRow: { flexDirection: 'row', marginTop: 8 },
  updateButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16 },
  updateButtonIcon: { marginRight: 8 },
  updateButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
}) as any;
