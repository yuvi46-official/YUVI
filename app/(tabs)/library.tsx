import React, { useState, useEffect, useContext, useCallback } from 'react';
import { View, StyleSheet, StatusBar, ScrollView, TouchableOpacity, Text, Modal, TextInput, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PlaylistList } from '@/components/PlaylistList';
import { PlaylistCard } from '@/components/PlaylistCard';
import { useLikedSongs } from '@/hooks/useLikedSongs';
import { MusicPlayerContext } from './_layout';
import { Ionicons } from '@expo/vector-icons';
import { PlaylistStorage, Playlist } from '@/lib/playlist-storage';
import { MusicAPI } from '@/lib/music-api';
import { useFocusEffect } from 'expo-router';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { importSpotifyPlaylist } from '@/lib/spotify-import';
import { Track } from '@/types/music';
import { User } from 'lucide-react-native';

export default function LibraryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme !== 'light';
  const theme = {
    background: isDark ? '#121212' : '#f5efe6',
    surface: isDark ? '#181818' : '#fffaf2',
    surfaceAlt: isDark ? '#242424' : '#efe4d6',
    textPrimary: isDark ? '#fff' : '#2d2219',
    textSecondary: isDark ? '#888' : '#7a6251',
    border: isDark ? '#282828' : '#e4d5c5',
    accent: isDark ? '#1DB954' : '#167c3a',
  };
  const { handleTrackSelect, currentTrack, isPlaying } = useContext(MusicPlayerContext);
  const { getLikedSongsAsTrack, isLiked, toggleLike } = useLikedSongs();
  const likedTracks = getLikedSongsAsTrack();

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<any[]>([]);
  const [showLikedSongs, setShowLikedSongs] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importName, setImportName] = useState('');
  const [importStatus, setImportStatus] = useState<'idle' | 'fetching' | 'resolving' | 'done' | 'error'>('idle');
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const [playlistCovers, setPlaylistCovers] = useState<Record<string, string>>({});
  const [activeFilter, setActiveFilter] = useState<'all' | 'playlists' | 'downloaded' | 'recent'>('all');
  const [downloadedTracks, setDownloadedTracks] = useState<Track[]>([]);
  const [recentTracks, setRecentTracks] = useState<Track[]>([]);

  const clearLegacySavedMedia = useCallback(async () => {
    const keys = await AsyncStorage.getAllKeys();
    const savedKeys = keys.filter(key => /^saved_(album|artist|playlist)_/.test(key));
    if (savedKeys.length) await AsyncStorage.multiRemove(savedKeys);
  }, []);

  const refreshSelectedPlaylistTracks = async (playlistName: string) => {
    const updated = (await PlaylistStorage.getPlaylists()).find(pl => pl.name === playlistName);
    if (!updated) {
      setSelectedPlaylist(null);
      setPlaylistTracks([]);
      return;
    }
    setSelectedPlaylist(updated);
    const tracks = await PlaylistStorage.getPlaylistTracks(updated);
    setPlaylistTracks(tracks);
  };

  const fetchPlaylists = useCallback(async () => {
    const pls = await PlaylistStorage.getPlaylists();

    const filteredPlaylists = pls.filter(pl => pl.name !== 'offline');
    setPlaylists(filteredPlaylists);

    const covers: Record<string, string> = {};
    for (const pl of filteredPlaylists) {
      if (pl.trackIds.length > 0) {
        const track = await PlaylistStorage.getTrackData(pl.trackIds[0]);
        if (track && track.images) {
          covers[pl.name] = MusicAPI.getOptimalImage(track.images);
        }
      }
    }
    setPlaylistCovers(covers);
  }, []);

  const fetchLibraryCollections = useCallback(async () => {
    try {
      const recent = await MusicAPI.getRecentlyPlayed();
      setRecentTracks(recent);
      const allPlaylists = await PlaylistStorage.getPlaylists();
      const offline = allPlaylists.find(pl => pl.name === 'offline');
      if (!offline) { setDownloadedTracks([]); return; }
      const ids = [...offline.trackIds].reverse();
      const entries = await Promise.all(ids.map(async id => {
        try {
          const raw = await AsyncStorage.getItem(`offline_${id}`);
          if (raw) {
            const meta = JSON.parse(raw);
            if (meta?.trackData) return meta.trackData as Track;
          }
        } catch { /* Ignore an invalid offline metadata entry. */ }
        return null;
      }));
      setDownloadedTracks(entries.filter((track): track is Track => !!track));
    } catch (error) {
      console.error('Failed to load Library collections:', error);
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      fetchPlaylists();
      void fetchLibraryCollections();
      void clearLegacySavedMedia();
    }, [fetchPlaylists, fetchLibraryCollections, clearLegacySavedMedia])
  );

  const handlePlaylistPress = async (playlist: Playlist) => {
    await refreshSelectedPlaylistTracks(playlist.name);
  };

  const handleCreatePlaylist = async () => {
    setShowCreateModal(true);
  };

  const handleCreatePlaylistSubmit = async () => {
    if (!newPlaylistName.trim()) return;
    await PlaylistStorage.addPlaylist({
      name: newPlaylistName.trim(),
      cover: '',
      trackIds: [],
    });
    setNewPlaylistName('');
    setShowCreateModal(false);
    fetchPlaylists();
  };

  const handleImportSpotify = async () => {
    if (!importUrl.trim() || !importName.trim()) return;
    setImportStatus('fetching');
    setImportProgress({ current: 0, total: 0 });
    try {
      const result = await importSpotifyPlaylist(
        importUrl.trim(),
        importName.trim(),
        (msg, current, total) => {
          if (current !== undefined && total !== undefined) {
            setImportProgress({ current, total });
            if (current < total) {
              setImportStatus('resolving');
            } else {
              setImportStatus('done');
            }
          }
        }
      );
      setImportStatus(result.success ? 'done' : 'error');
    } catch (e) {
      console.error('Spotify import failed:', e);
      setImportStatus('error');
    }
  };

  const handleBackToLibrary = () => {
    setSelectedPlaylist(null);
    setShowLikedSongs(false);
    setPlaylistTracks([]);
  };

  const handleRemoveTrackFromPlaylist = async (trackId: string, playlistName: string) => {
    await PlaylistStorage.removeTrackFromPlaylist(trackId, playlistName);
    await fetchPlaylists();
    if (selectedPlaylist) await refreshSelectedPlaylistTracks(playlistName);
  };

  const handlePlaylistPlay = async (playlist: Playlist, shuffle = false) => {
    const tracks = await PlaylistStorage.getPlaylistTracks(playlist);
    if (tracks.length > 0) {
      let playTracks = tracks;
      if (shuffle) {
        playTracks = [...tracks].sort(() => Math.random() - 0.5);
      }
      handleTrackSelect(playTracks[0], playTracks, 0);
    }
  };

  const handleLikedSongsPlay = (shuffle = false) => {
    let playTracks = likedTracks;
    if (shuffle) {
      playTracks = [...likedTracks].sort(() => Math.random() - 0.5);
    }
    if (playTracks.length > 0) {
      handleTrackSelect(playTracks[0], playTracks, 0);
    }
  };

  const handleDeletePlaylist = async (playlist: Playlist) => {
    Alert.alert(
      'Delete Playlist',
      `Are you sure you want to delete the playlist "${playlist.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            const all = await PlaylistStorage.getPlaylists();
            const updated = all.filter(pl => pl.name !== playlist.name);
            await PlaylistStorage.savePlaylists(updated);
            fetchPlaylists();
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={theme.background} translucent={false} />
      {showLikedSongs ? (
        <View style={[styles.scrollContent, { flex: 1 }]}>
          <TouchableOpacity onPress={handleBackToLibrary} style={styles.backButton}>
            <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
            <Text style={{ color: theme.textPrimary, fontSize: 16, marginLeft: 4 }}>{t('components.back_to_library')}</Text>
          </TouchableOpacity>
          <PlaylistCard
            playlist={{
              name: t('library.liked_songs'),
              cover: likedTracks[0]?.images?.large || 'https://misc.scdn.co/liked-songs/liked-songs-640.png',
              trackCount: likedTracks.length,
            }}
            onPress={() => {}}
            onShuffle={() => handleLikedSongsPlay(true)}
            onPlay={() => handleLikedSongsPlay(false)}
            theme={{ surface: theme.surface, border: theme.border, textPrimary: theme.textPrimary, textSecondary: theme.textSecondary, accent: theme.accent, icon: theme.textPrimary }}
          />
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{t('components.tracks')}</Text>
          <FlatList
            data={likedTracks}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item, index }) => {
              const isActiveTrack = currentTrack?.id?.toString() === item.id?.toString();
              const isCurrentlyPlaying = isActiveTrack && isPlaying;
              return (
                <TouchableOpacity
                  onPress={() => handleTrackSelect(item, likedTracks, index)}
                  activeOpacity={0.75}
                  style={[
                    styles.playlistTrackRow,
                    { backgroundColor: theme.surface, borderColor: isActiveTrack ? theme.accent : theme.border },
                    isActiveTrack && { borderWidth: 1.5 },
                  ]}
                >
                  <View style={styles.playlistArtWrapper}>
                    <Image
                      source={{ uri: item.images?.large || item.albumCover }}
                      style={styles.playlistAlbumArt}
                      contentFit="cover"
                    />
                    {isActiveTrack && (
                      <View style={[styles.playlistArtOverlay, { backgroundColor: '#000000aa' }]}>
                        <Ionicons
                          name={isCurrentlyPlaying ? 'musical-notes' : 'pause'}
                          size={18}
                          color={theme.accent}
                        />
                      </View>
                    )}
                  </View>
                  <View style={styles.playlistTrackInfo}>
                    <Text
                      style={[styles.playlistTrackTitle, { color: isActiveTrack ? theme.accent : theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.playlistTrackArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </View>
                  <View style={styles.playlistActionRow}>
                    <TouchableOpacity style={styles.playlistIconButton} onPress={() => toggleLike(item)}>
                      <Ionicons
                        name={isLiked(item.id) ? 'heart' : 'heart-outline'}
                        size={20}
                        color={isLiked(item.id) ? theme.accent : theme.textPrimary}
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={<Text style={{ color: theme.textSecondary, marginTop: 16 }}>{t('components.no_liked_songs')}</Text>}
            contentContainerStyle={{ paddingBottom: 120 }}
            removeClippedSubviews
            maxToRenderPerBatch={10}
            windowSize={8}
            initialNumToRender={12}
          />
        </View>
      ) : !selectedPlaylist ? (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          <View style={styles.libraryHeaderRow}>
            <View style={styles.libraryHeaderLeft}>
              <View style={styles.libraryAvatar}>
                <User size={18} color="#000000" />
              </View>
              <Text style={[styles.libraryHeaderTitle, { color: theme.textPrimary }]}>Your Library</Text>
            </View>
            <View style={styles.libraryHeaderActions}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create playlist" style={[styles.libraryHeaderActionButton, { backgroundColor: theme.surfaceAlt }]} onPress={handleCreatePlaylist}>
                <Ionicons name="add" size={22} color={theme.textPrimary} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Import from Spotify" style={[styles.libraryHeaderActionButton, { backgroundColor: theme.surfaceAlt }]} onPress={() => setShowImportModal(true)}>
                <Ionicons name="cloud-download-outline" size={20} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.libraryFilters}>
            {([{key:'all',label:'All'},{key:'playlists',label:'Playlists'},{key:'downloaded',label:'Downloaded'},{key:'recent',label:'Recent History'}] as const).map(filter => (
              <TouchableOpacity key={filter.key} onPress={() => setActiveFilter(filter.key)} style={[styles.libraryFilterPill, { backgroundColor: activeFilter === filter.key ? theme.accent : theme.surfaceAlt, borderColor: activeFilter === filter.key ? theme.accent : theme.border }]}>
                <Text style={{ color: activeFilter === filter.key ? '#000' : theme.textPrimary, fontSize: 13, fontWeight: '700' }}>{filter.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {(activeFilter === 'all' || activeFilter === 'playlists') && <>
          <PlaylistCard
            playlist={{
              name: t('library.liked_songs'),
              cover: likedTracks[0]?.images?.large || 'https://misc.scdn.co/liked-songs/liked-songs-640.png',
              trackCount: likedTracks.length,
            }}
            onPress={() => setShowLikedSongs(true)}
            onShuffle={() => handleLikedSongsPlay(true)}
            onPlay={() => handleLikedSongsPlay(false)}
            theme={{ surface: theme.surface, border: theme.border, textPrimary: theme.textPrimary, textSecondary: theme.textSecondary, accent: theme.accent, icon: theme.textPrimary }}
          />
          <PlaylistList
            playlists={playlists.map(pl => ({
              ...pl,
              trackCount: pl.trackIds.length,
              cover: playlistCovers[pl.name] || 'https://misc.scdn.co/liked-songs/liked-songs-640.png',
            }))}
            onPlaylistPress={handlePlaylistPress}
            onPlaylistShuffle={pl => handlePlaylistPlay(pl, true)}
            onPlaylistPlay={pl => handlePlaylistPlay(pl, false)}
            onPlaylistLongPress={handleDeletePlaylist}
            onPlaylistDelete={handleDeletePlaylist}
            theme={{ surface: theme.surface, border: theme.border, textPrimary: theme.textPrimary, textSecondary: theme.textSecondary, accent: theme.accent, icon: theme.textPrimary }}
          />

          </>}
          {(activeFilter === 'all' || activeFilter === 'recent') && recentTracks.length > 0 && <View style={{ marginTop: 20 }}>
            <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>Recently Played</Text>
            {recentTracks.map((track, index) => (
              <TouchableOpacity key={`recent-${track.id}`} style={[styles.libraryTrackRow, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => handleTrackSelect(track, recentTracks, index)}>
                <Image source={{ uri: track.images?.large || track.albumCover }} style={styles.libraryTrackArt} contentFit="cover" />
                <View style={{ flex: 1, marginLeft: 12 }}><Text numberOfLines={1} style={{ color: theme.textPrimary, fontWeight: '700' }}>{track.title}</Text><Text numberOfLines={1} style={{ color: theme.textSecondary, fontSize: 12, marginTop: 3 }}>{track.artist}</Text></View>
              </TouchableOpacity>
            ))}
          </View>}
          {activeFilter === 'downloaded' && <View style={{ marginTop: 12 }}>
            <View style={styles.librarySectionHeader}><Text style={[styles.sectionTitle, { color: theme.textPrimary, marginBottom: 0 }]}>Downloaded Music</Text><TouchableOpacity onPress={() => router.push('/downloads' as any)}><Text style={{ color: theme.accent, fontWeight: '700' }}>Manage</Text></TouchableOpacity></View>
            {downloadedTracks.map((track, index) => (
              <TouchableOpacity key={`download-${track.id}`} style={[styles.libraryTrackRow, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => handleTrackSelect(track, downloadedTracks, index)}>
                <Image source={{ uri: track.images?.large || track.albumCover }} style={styles.libraryTrackArt} contentFit="cover" />
                <View style={{ flex: 1, marginLeft: 12 }}><Text numberOfLines={1} style={{ color: theme.textPrimary, fontWeight: '700' }}>{track.title}</Text><Text numberOfLines={1} style={{ color: theme.textSecondary, fontSize: 12, marginTop: 3 }}>{track.artist}</Text></View>
                <Ionicons name="download" size={18} color={theme.accent} />
              </TouchableOpacity>
            ))}
            {downloadedTracks.length === 0 && <Text style={{ color: theme.textSecondary, marginTop: 18 }}>No downloaded music yet.</Text>}
          </View>}
          {activeFilter === 'recent' && recentTracks.length === 0 && <Text style={{ color: theme.textSecondary, marginTop: 18 }}>No recent history yet.</Text>}
          <View style={{ height: 120 }} />
        </ScrollView>
      ) : (
        <View style={[styles.scrollContent, { flex: 1 }]}>
          <TouchableOpacity onPress={handleBackToLibrary} style={styles.backButton}>
            <Ionicons name="chevron-back" size={22} color={theme.textPrimary} />
            <Text style={{ color: theme.textPrimary, fontSize: 16, marginLeft: 4 }}>{t('components.back_to_library')}</Text>
          </TouchableOpacity>
          <PlaylistCard
            playlist={{
              ...selectedPlaylist,
              trackCount: selectedPlaylist.trackIds.length,
              cover: (() => {
                if (selectedPlaylist.trackIds.length > 0) {
                  const lastTrackId = selectedPlaylist.trackIds[selectedPlaylist.trackIds.length - 1];
                  const track = [...likedTracks, ...playlistTracks].find(t => t.id.toString() === lastTrackId);
                  if (track && track.images) {
                    return MusicAPI.getOptimalImage(track.images);
                  }
                }
                return 'https://misc.scdn.co/liked-songs/liked-songs-640.png';
              })(),
            }}
            onPress={() => {}}
            onShuffle={() => handlePlaylistPlay(selectedPlaylist, true)}
            onPlay={() => handlePlaylistPlay(selectedPlaylist, false)}
            theme={{ surface: theme.surface, border: theme.border, textPrimary: theme.textPrimary, textSecondary: theme.textSecondary, accent: theme.accent, icon: theme.textPrimary }}
          />
          <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{t('components.tracks')}</Text>
          <FlatList
            data={playlistTracks}
            keyExtractor={(item) => item.id.toString()}
            renderItem={({ item, index }) => {
              const isActiveTrack = currentTrack?.id?.toString() === item.id?.toString();
              const isCurrentlyPlaying = isActiveTrack && isPlaying;
              return (
                <TouchableOpacity
                  onPress={() => handleTrackSelect(item, playlistTracks, index)}
                  activeOpacity={0.75}
                  style={[
                    styles.playlistTrackRow,
                    { backgroundColor: theme.surface, borderColor: isActiveTrack ? theme.accent : theme.border },
                    isActiveTrack && { borderWidth: 1.5 },
                  ]}
                >
                  <View style={styles.playlistArtWrapper}>
                    <Image
                      source={{ uri: item.images?.large || item.albumCover }}
                      style={styles.playlistAlbumArt}
                      contentFit="cover"
                    />
                    {isActiveTrack && (
                      <View style={[styles.playlistArtOverlay, { backgroundColor: '#000000aa' }]}>
                        <Ionicons
                          name={isCurrentlyPlaying ? 'musical-notes' : 'pause'}
                          size={18}
                          color={theme.accent}
                        />
                      </View>
                    )}
                  </View>
                  <View style={styles.playlistTrackInfo}>
                    <Text
                      style={[styles.playlistTrackTitle, { color: isActiveTrack ? theme.accent : theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text style={[styles.playlistTrackArtist, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </View>
                  <View style={styles.playlistActionRow}>
                    <TouchableOpacity style={styles.playlistIconButton} onPress={() => toggleLike(item)}>
                      <Ionicons
                        name={isLiked(item.id) ? 'heart' : 'heart-outline'}
                        size={20}
                        color={isLiked(item.id) ? theme.accent : theme.textPrimary}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.playlistIconButton} onPress={() => handleRemoveTrackFromPlaylist(item.id.toString(), selectedPlaylist.name)}>
                      <Ionicons name="trash" size={20} color="#ff4444" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={<Text style={{ color: theme.textSecondary, marginTop: 16 }}>{t('components.no_tracks_playlist')}</Text>}
            contentContainerStyle={{ paddingBottom: 120 }}
            extraData={playlistTracks}
            removeClippedSubviews
            maxToRenderPerBatch={10}
            windowSize={8}
            initialNumToRender={12}
          />
      </View>
      )}
      <Modal visible={showCreateModal} transparent animationType="fade" onRequestClose={() => setShowCreateModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{t('components.create_playlist')}</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surfaceAlt, color: theme.textPrimary, borderColor: theme.border }]}
              placeholder={t('components.playlist_name')}
              placeholderTextColor={theme.textSecondary}
              value={newPlaylistName}
              onChangeText={setNewPlaylistName}
            />
            <TouchableOpacity
              style={[styles.createButtonIconOnly, { marginTop: 18, backgroundColor: theme.surface, borderColor: theme.border }]}
              onPress={handleCreatePlaylistSubmit}
            >
              <Ionicons name="add-circle" size={32} color={theme.accent} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelButton} onPress={() => setShowCreateModal(false)}>
              <Text style={{ color: theme.textPrimary, fontSize: 15 }}>{t('components.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={showImportModal} transparent animationType="fade" onRequestClose={() => setShowImportModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Import from Spotify</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surfaceAlt, color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="Spotify playlist URL"
              placeholderTextColor={theme.textSecondary}
              value={importUrl}
              onChangeText={setImportUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TextInput
              style={[styles.input, { backgroundColor: theme.surfaceAlt, color: theme.textPrimary, borderColor: theme.border }]}
              placeholder="New playlist name"
              placeholderTextColor={theme.textSecondary}
              value={importName}
              onChangeText={setImportName}
            />
            {importStatus !== 'idle' && (
              <Text style={[styles.importStatusText, { color: theme.textSecondary }]}>
                {importStatus === 'fetching' && 'Fetching playlist...'}
                {importStatus === 'resolving' && `Importing track ${importProgress.current} of ${importProgress.total}...`}
                {importStatus === 'done' && (
                  <Text style={{ color: theme.accent }}>
                    Done! {importProgress.current} track{importProgress.current !== 1 ? 's' : ''} matched
                  </Text>
                )}
                {importStatus === 'error' && (
                  <Text style={{ color: '#ff4444' }}>
                    Could not import from that playlist. Try another URL.
                  </Text>
                )}
              </Text>
            )}
            <View style={{ flexDirection: 'row', marginTop: 18, gap: 12 }}>
              <TouchableOpacity
                style={[styles.importModalButton, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => {
                  setShowImportModal(false);
                  if (importStatus !== 'fetching' && importStatus !== 'resolving') {
                    setImportStatus('idle');
                    setImportUrl('');
                    setImportName('');
                    fetchPlaylists();
                  }
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '600' }}>
                  {importStatus === 'done' || importStatus === 'error' ? 'Close' : 'Cancel'}
                </Text>
              </TouchableOpacity>
              {importStatus === 'idle' && (
                <TouchableOpacity
                  style={[styles.importModalButton, { backgroundColor: theme.accent, borderColor: theme.accent }]}
                  onPress={handleImportSpotify}
                >
                  <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Import</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  createButtonIconOnly: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  libraryHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, paddingTop: 4 },
  libraryHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
  libraryAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#35C759', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  libraryHeaderTitle: { fontSize: 24, fontWeight: '800' },
  libraryHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  libraryHeaderActionButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  libraryFilters: { flexDirection: 'row', alignItems: 'center', paddingBottom: 16, gap: 8 },
  libraryFilterPill: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1 },
  libraryTrackRow: { minHeight: 64, borderRadius: 10, borderWidth: 1, padding: 8, marginBottom: 7, flexDirection: 'row', alignItems: 'center' },
  libraryTrackArt: { width: 48, height: 48, borderRadius: 6 },
  librarySectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 18,
    marginLeft: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBox: {
    backgroundColor: '#181818',
    borderWidth: 1,
    borderColor: '#242424',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    alignItems: 'center',
  },
  modalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 18,
  },
  input: {
    backgroundColor: '#222',
    color: '#fff',
    borderWidth: 1,
    borderColor: '#2b2b2b',
    borderRadius: 8,
    padding: 12,
    width: '100%',
    marginBottom: 12,
    fontSize: 15,
  },
  cancelButton: {
    marginTop: 10,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    marginLeft: 2,
  },
  trackRow: {
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
  },
  trackRowTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 1,
  },
  trackRowArtist: {
    color: '#888',
    fontSize: 12,
  },
  trackRowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    marginBottom: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  trackDivider: {
    height: 1,
    marginVertical: 2,
    marginLeft: 8,
    marginRight: 8,
  },
  iconButton: {
    marginHorizontal: 2,
    padding: 8,
    borderRadius: 16,
  },
  removeButton: {
    marginLeft: 6,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  playlistTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 10,
    padding: 10,
  },
  playlistArtWrapper: {
    position: 'relative',
    marginRight: 14,
  },
  playlistAlbumArt: {
    width: 54,
    height: 54,
    borderRadius: 8,
    backgroundColor: '#222',
  },
  playlistArtOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistTrackInfo: {
    flex: 1,
    marginRight: 8,
  },
  playlistTrackTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  playlistTrackArtist: {
    fontSize: 13,
  },
  playlistActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  playlistIconButton: {
    padding: 6,
    borderRadius: 16,
  },
  importStatusText: {
    fontSize: 14,
    marginVertical: 12,
    textAlign: 'center',
  },
  importModalButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
  },
});
