import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from '../lib/db';
import { CATALOG } from '../data/catalog';
import { OPEN_INGREDIENTS } from '../data/ingredientFoods';
import { USDA_FOODS } from '../data/usda';
import { computeTargets, type TargetResult } from '../lib/nutrition';
import type { Food, Profile } from '../lib/types';
import { photoBlob } from '../lib/photos';

/** undefined: yükleniyor, null: profil yok */
export function useProfile(): Profile | null | undefined {
  return useLiveQuery(async () => (await db.profile.get('me')) ?? null, []);
}

export function useTargets(profile: Profile | null | undefined): TargetResult | null {
  return useMemo(() => (profile ? computeTargets(profile) : null), [profile]);
}

export function useCustomFoods(): Food[] {
  return useLiveQuery(() => db.foods.toArray(), [], []) ?? [];
}

export function useAllFoods(): { list: Food[]; byId: Map<string, Food> } {
  const custom = useCustomFoods();
  return useMemo(() => {
    const list = [...custom, ...CATALOG, ...USDA_FOODS, ...OPEN_INGREDIENTS];
    return { list, byId: new Map(list.map((f) => [f.id, f])) };
  }, [custom]);
}

/** Favori yemek kimlikleri, en son eklenen önde */
export function useFavorites(): string[] {
  return useLiveQuery(async () => (await db.favorites.toArray()).sort((a, b) => b.createdAt - a.createdAt).map((f) => f.foodId), [], []) ?? [];
}

export function useSetting<T>(key: string, fallback: T): T | undefined {
  return useLiveQuery(async () => {
    const row = await db.settings.get(key);
    return row === undefined ? fallback : (row.value as T);
  }, [key]);
}

/** Blob için nesne URL'si üretir ve bileşen kalkınca serbest bırakır. */
export function useObjectUrl(blob: Blob | undefined | null): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function usePhoto(id: string | undefined): Blob | undefined {
  return useLiveQuery(async () => {
    const p = id ? await db.photos.get(id) : undefined;
    return p ? photoBlob(p) : undefined;
  }, [id]);
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
