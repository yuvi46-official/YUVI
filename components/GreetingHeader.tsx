import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing, AccessibilityInfo } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from '@/hooks/useColorScheme';
import { useTranslation } from 'react-i18next';
import { typography } from '@/constants/typography';

const nightQuotes = [
  'Time to rest your ears, the music will be here tomorrow.',
  'The stars are playing their own melody tonight.',
  'Sweet dreams are made of these… and playlists.',
  'Shh… the playlist is dreaming too.',
  'Moonlight and melodies — save some for tomorrow.',
  'Your ears deserve a break. See you in the AM.',
];

const NOTES = [
  { icon: 'musical-note', right: 18, size: 20, start: 0, dur: 4800 },
  { icon: 'musical-notes', right: 58, size: 16, start: 1500, dur: 5400 },
  { icon: 'musical-note', right: 98, size: 14, start: 3000, dur: 5000 },
  { icon: 'musical-notes', right: 138, size: 18, start: 2100, dur: 5800 },
] as const;
const RISE = 150;

export function GreetingHeader() {
  const scheme = useColorScheme();
  const isDark = scheme !== 'light';
  const { t } = useTranslation();

  const hour = new Date().getHours();
  const isLateNight = hour >= 22 || hour < 5;

  const greeting = useMemo(() => {
    if (isLateNight) {
      const idx = Math.floor(Math.random() * nightQuotes.length);
      return nightQuotes[idx];
    }
    if (hour < 12) return t('home.good_morning');
    if (hour < 18) return t('home.good_afternoon');
    return t('home.good_evening');
  }, [hour, isLateNight, t]);

  const colors = isLateNight
    ? (isDark ? ['#0d1a33', '#0a0f1a'] as const : ['#c8d4e6', '#dce3ed'] as const)
    : (isDark ? ['#0d3320', '#0b1a12'] as const : ['#d4e9d6', '#e8f0e6'] as const);

  const iconColor = isLateNight
    ? (isDark ? '#6b8fc4' : '#4a6b8a')
    : (isDark ? '#1DB954' : '#167c3a');

  const [width, setWidth] = useState(0);
  const enter = useRef(new Animated.Value(0)).current;
  const textIn = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const notes = useRef(NOTES.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    let cancelled = false;
    const loops: Animated.CompositeAnimation[] = [];
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 50, useNativeDriver: true }).start();
    Animated.timing(textIn, {
      toValue: 1, duration: 550, delay: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();

    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      const run = (anim: Animated.CompositeAnimation) => { loops.push(anim); anim.start(); };
      notes.forEach((n, i) => run(Animated.sequence([
        Animated.delay(NOTES[i].start),
        Animated.loop(Animated.sequence([
          Animated.timing(n, { toValue: 1, duration: NOTES[i].dur, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          Animated.timing(n, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])),
      ])));
      run(Animated.loop(Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])));
    }).catch(() => {});

    return () => {
      cancelled = true;
      loops.forEach((l) => l.stop());
    };
  }, [notes, enter, float, shine, textIn]);

  const cardMotion = {
    opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  };
  const textMotion = {
    opacity: textIn,
    transform: [{ translateY: textIn.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  };

  return (
    <Animated.View style={[styles.wrapper, cardMotion]}>
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.container}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {!isLateNight && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {NOTES.map((n, i) => (
              <Animated.View
                key={`note-${i}`}
                style={{
                  position: 'absolute',
                  right: n.right,
                  bottom: -26,
                  opacity: notes[i].interpolate({ inputRange: [0, 0.15, 0.6, 1], outputRange: [0, 0.8, 0.5, 0] }),
                  transform: [
                    { translateY: notes[i].interpolate({ inputRange: [0, 1], outputRange: [0, -RISE] }) },
                    { rotate: notes[i].interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '18deg'] }) },
                  ],
                }}
              >
                <Ionicons name={n.icon} size={n.size} color={iconColor} />
              </Animated.View>
            ))}
          </View>
        )}
        <View style={styles.topRow}>
          {isLateNight ? (
            <Animated.View style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }}>
              <Ionicons name="moon-outline" size={26} color={iconColor} />
            </Animated.View>
          ) : (
            <View style={styles.noteSpacer} />
          )}
        </View>
        <Animated.View style={textMotion}>
          <Text
            style={[styles.greeting, isLateNight && styles.greetingNight, { color: isDark ? '#fff' : '#1a2e1a' }]}
            numberOfLines={3}
          >
            {greeting}
          </Text>
          {!isLateNight && (
            <Text style={[styles.subtitle, { color: isDark ? '#a9c9b5' : '#4a6b4a' }]} numberOfLines={2}>
              {t('home.ready_to_explore')}
            </Text>
          )}
        </Animated.View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  container: {
    flex: 1,
    minHeight: 112,
    borderRadius: 18,
    padding: 14,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  shine: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    width: 56,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  noteSpacer: { height: 26 },
  greeting: {
    ...typography.h4,
    marginBottom: 2,
  },
  greetingNight: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.caption,
  },
});
