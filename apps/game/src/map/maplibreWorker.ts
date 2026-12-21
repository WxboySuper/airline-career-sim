import { setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

/** Local bundled URL for the MapLibre GL worker script. */
export const MAPLIBRE_WORKER_URL: string = maplibreWorkerUrl;

/**
 * Configures MapLibre GL to load its worker from the bundled local asset.
 *
 * Without this, MapLibre guesses a worker path next to the app bundle, which the
 * production build does not emit.
 */
export function configureMaplibreWorker(): void {
  setWorkerUrl(MAPLIBRE_WORKER_URL);
}
