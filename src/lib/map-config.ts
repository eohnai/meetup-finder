// Map settings shared by the app. No DOM here, so tests can import it.

export const ONEMAP_NIGHT_URL = 'https://www.onemap.gov.sg/maps/tiles/Night/{z}/{x}/{y}.png';

export const ONEMAP_ATTRIBUTION =
  '<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:20px;width:20px;vertical-align:middle" alt=""/> ' +
  '<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener">OneMap</a> &copy; contributors | ' +
  '<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener">Singapore Land Authority</a>';

/** South-west and north-east corners of mainland Singapore, as [lat, lng]. */
export const SINGAPORE_BOUNDS: [[number, number], [number, number]] = [
  [1.2300, 103.6200],
  [1.4700, 104.0300],
];

/**
 * OneMap serves tiles for zoom 11 to 19, but zoom 11 is an overview picture
 * with an inset, not a real map. Below zoom 12 we scale zoom 12 tiles down.
 */
export const MIN_NATIVE_ZOOM = 12;
export const MIN_ZOOM = 9.5;
export const MAX_ZOOM = 19;

/** True if a [lat, lng] point lies inside the bounds. */
export function inBounds(
  [lat, lng]: [number, number],
  bounds: [[number, number], [number, number]] = SINGAPORE_BOUNDS,
): boolean {
  const [[s, w], [n, e]] = bounds;
  return lat >= s && lat <= n && lng >= w && lng <= e;
}
