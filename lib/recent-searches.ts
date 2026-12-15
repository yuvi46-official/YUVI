import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { Track } from '@/types/music';

const KEY = '@yuvi_recent_items_v2';
const MAX = 20;

export type RecentKind = 'query' | 'track' | 'album' | 'artist' | 'playlist';

export interface RecentItem {
  kind: RecentKind;
  id: string;
  title: string;
  subtitle: string;
  image: string;
  track?: Track;
}

let cache: RecentItem[] | null = null;
const listeners = new Set<(items: RecentItem[]) => void>();

async function load(): Promise<RecentItem[]> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? parsed.filter((i) => i && i.id && i.title) : [];
  } catch {
    cache = [];
  }
  return cache!;
}

async function commit(next: RecentItem[]) {
  cache = next;
  listeners.forEach((l) => l(next));
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch { /* best effort */ }
}

export function addRecentQuery(query: string) {
  const clean = query.trim();
  if (!clean) return Promise.resolve();
  return addRecent({ kind: 'query', id: clean.toLowerCase(), title: clean, subtitle: '', image: '' });
}

export async function addRecent(item: RecentItem) {
  const current = await load();
  const next = [item, ...current.filter((i) => !(i.kind === item.kind && String(i.id) === String(item.id)))].slice(0, MAX);
  await commit(next);
}

export async function removeRecent(kind: RecentKind, id: string) {
  const current = await load();
  await commit(current.filter((i) => !(i.kind === kind && String(i.id) === String(id))));
}

export async function clearRecents() {
  await commit([]);
}

export function useRecentItems(): RecentItem[] {
  const [items, setItems] = useState<RecentItem[]>(cache ?? []);
  useEffect(() => {
    let active = true;
    load().then((i) => active && setItems(i));
    listeners.add(setItems);
    return () => {
      active = false;
      listeners.delete(setItems);
    };
  }, []);
  return items;
}
