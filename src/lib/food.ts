// Places to eat near each station, from public/data/food.json. The file is
// fetched once, the first time anyone asks, and every later call shares it.
import type { FoodFile, FoodKind, FoodPlace } from './types';

type Fetch = (url: string) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

export interface FoodSource {
  /** Places to eat near the station, best first. [] when the station has none or is not in the file. */
  foodFor(stationId: string): Promise<FoodPlace[]>;
}

/**
 * A food source that fetches `url` with `fetchFile` the first time it is
 * needed. Concurrent calls share the one fetch. A failed fetch is not kept,
 * so a later call tries again.
 */
export function createFoodSource(url: string, fetchFile: Fetch): FoodSource {
  let loading: Promise<FoodFile> | null = null;

  function load(): Promise<FoodFile> {
    loading ??= fetchFile(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load places to eat (HTTP ${res.status})`);
        return res.json() as Promise<FoodFile>;
      })
      .catch((err: unknown) => {
        loading = null;
        throw err;
      });
    return loading;
  }

  return {
    async foodFor(stationId) {
      const places = (await load()).stations[stationId];
      return Array.isArray(places) ? places : [];
    },
  };
}

const source = createFoodSource(`${import.meta.env.BASE_URL}data/food.json`, (url) => fetch(url));

/** Places to eat near the station, from public/data/food.json, which is fetched once. */
export function foodFor(stationId: string): Promise<FoodPlace[]> {
  return source.foodFor(stationId);
}

const KIND_LABELS: Record<FoodKind, string> = {
  'hawker centre': 'Hawker centre',
  'food court': 'Food court',
  kopitiam: 'Kopitiam',
  restaurant: 'Restaurant',
  cafe: 'Cafe',
  'fast food': 'Fast food',
};

/** "Hawker centre" for 'hawker centre'. */
export function kindLabel(kind: FoodKind): string {
  return KIND_LABELS[kind] ?? kind;
}

/** "about 4 min walk". Walking minutes are an estimate, so they always say "about". */
export function walkText(minutes: number): string {
  return `about ${minutes} min walk`;
}
