import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAX_ZOOM, MIN_NATIVE_ZOOM, MIN_ZOOM, ONEMAP_ATTRIBUTION, ONEMAP_NIGHT_URL, SINGAPORE_BOUNDS } from './lib/map-config';

/** Create the Leaflet map with OneMap Night tiles, fitted to Singapore. */
export function createMap(el: HTMLElement): L.Map {
  const bounds = L.latLngBounds(SINGAPORE_BOUNDS);
  const map = L.map(el, {
    // Added below on the right, so it stays clear of the panel on the left.
    zoomControl: false,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zoomSnap: 0.25,
    // Room to pan past the island's edge, so a route near the coast can sit
    // in the open part of the map between the two panels.
    maxBounds: bounds.pad(0.6),
    maxBoundsViscosity: 1,
    attributionControl: true,
  });
  L.tileLayer(ONEMAP_NIGHT_URL, {
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    minNativeZoom: MIN_NATIVE_ZOOM,
    detectRetina: false,
    attribution: ONEMAP_ATTRIBUTION,
  }).addTo(map);
  map.attributionControl.setPrefix(false);
  // Bottom right: the results panel covers the top right.
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  map.fitBounds(bounds);
  return map;
}
