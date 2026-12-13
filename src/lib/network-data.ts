// Loader for public/data/network.json. Kept apart from network-graph.ts,
// which the Node data scripts also use and which must not fetch.
import type { NetworkFile } from './types';

let loading: Promise<NetworkFile> | null = null;

/** Fetch public/data/network.json once. Later calls share the same result. */
export function loadNetwork(): Promise<NetworkFile> {
  loading ??= fetch(`${import.meta.env.BASE_URL}data/network.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`Could not load the train network (HTTP ${res.status})`);
      return res.json() as Promise<NetworkFile>;
    })
    .catch((err: unknown) => {
      loading = null; // let a later call try again
      throw err;
    });
  return loading;
}
