// The map side of a result: the whole network drawn faintly, and for the
// chosen station each friend's route in its line colours with a glow, the
// starting stations in the friends' colours, and the meeting station with a
// warm bloom. Only routes, starting stations and the meeting station glow.
//
// Animation ("draw-in together"): every route draws from its friend's
// starting station towards the meeting station at the same time, leg after
// leg, and then the station blooms. About 1 s in all. Under
// prefers-reduced-motion: reduce, everything appears at once.
import L from 'leaflet';
import type { FriendRoute } from './lib/meet';
import { LINES, type NetworkFile, type Station } from './lib/types';

/** How long each friend's route takes to draw, in ms. */
const DRAW_MS = 800;
/** When the bloom starts, in ms after the routes start. */
const BLOOM_DELAY_MS = 650;

export interface DrawnFriend {
  /** Position in the friends list: data-friend on the route paths. */
  index: number;
  name: string;
  color: string;
  start: Station;
  route: FriendRoute;
}

export interface Drawing {
  meet: Station;
  friends: DrawnFriend[];
  /** The other stations in the top 3, with their place (2 or 3). */
  others: { place: number; station: Station }[];
}

export interface RoutesLayer {
  /** Draw the whole network faintly. Call once, when network.json has loaded. */
  showNetwork(net: NetworkFile): void;
  /** Draw a result, replacing any earlier one. */
  draw(
    d: Drawing,
    opts: {
      animate: boolean;
      /** Fit the map to the routes with this padding, or null to keep the view (e.g. after a name change). */
      fitPadding: { topLeft: L.PointExpression; bottomRight: L.PointExpression } | null;
    },
  ): void;
  clear(): void;
}

export function createRoutesLayer(map: L.Map): RoutesLayer {
  // Panes keep the order fixed: network, then routes, then markers.
  map.createPane('network').style.zIndex = '350';
  map.createPane('routes').style.zIndex = '420';
  map.createPane('stations').style.zIndex = '620';
  const network = L.layerGroup().addTo(map);
  const result = L.layerGroup().addTo(map);
  const container = map.getContainer();

  // A zoom changes the path lengths, so a draw-in in progress would cut the
  // lines short. Finish it at once instead.
  map.on('zoomstart', finishAnimation);

  function finishAnimation(): void {
    container.querySelectorAll<SVGPathElement>('path.route-draw').forEach(endDraw);
  }

  return {
    showNetwork(net) {
      network.clearLayers();
      for (const e of net.edges) {
        L.polyline(e.shape, {
          pane: 'network',
          color: LINES[e.line].color,
          weight: 2.5,
          opacity: 0.24,
          interactive: false,
          className: `net-line net-${e.line}`,
        }).addTo(network);
      }
      map.attributionControl.addAttribution(
        'Train times: <a href="https://datamall.lta.gov.sg/">LTA DataMall</a> · Tracks © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      );
    },

    draw(d, opts) {
      result.clearLayers();
      const animate = opts.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      container.dataset.routeMotion = animate ? 'draw' : 'none';

      // Fit first, without animation, so the paths are measured at the final zoom.
      if (opts.fitPadding) {
        const points: L.LatLngExpression[] = [[d.meet.lat, d.meet.lng]];
        for (const f of d.friends) {
          points.push([f.start.lat, f.start.lng]);
          for (const leg of f.route.legs) points.push(...leg.shape);
        }
        map.fitBounds(L.latLngBounds(points), {
          paddingTopLeft: opts.fitPadding.topLeft,
          paddingBottomRight: opts.fitPadding.bottomRight,
          maxZoom: 14,
          animate: false,
        });
      }

      for (const f of d.friends) drawRoute(f, animate);

      // The other top-3 stations: a plain ring and their place, no glow.
      for (const o of d.others) {
        L.marker([o.station.lat, o.station.lng], {
          pane: 'stations',
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'alt-marker',
            iconSize: [0, 0],
            html: `<span class="alt-ring"></span><span class="alt-name">${o.place} · ${esc(o.station.name)}</span>`,
          }),
        }).addTo(result);
      }

      // Starting stations, one marker per station, named after its friends.
      const byStation = new Map<string, DrawnFriend[]>();
      for (const f of d.friends) {
        if (f.start.id === d.meet.id) continue; // they are at the bloom already
        byStation.set(f.start.id, [...(byStation.get(f.start.id) ?? []), f]);
      }
      for (const group of byStation.values()) {
        const st = group[0].start;
        const names = group.map((f) => `<span style="color:${f.color}">${esc(f.name)}</span>`).join(', ');
        L.marker([st.lat, st.lng], {
          pane: 'stations',
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'home-marker',
            iconSize: [0, 0],
            html: `<span class="home-dot" style="--c:${group[0].color}"></span><span class="home-name">${names}</span>`,
          }),
        }).addTo(result);
      }

      // The meeting station with its bloom.
      L.marker([d.meet.lat, d.meet.lng], {
        pane: 'stations',
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        icon: L.divIcon({
          className: 'meet-marker',
          iconSize: [0, 0],
          html:
            `<span class="meet-bloom${animate ? ' bloom-in' : ''}" style="--d:${BLOOM_DELAY_MS}ms"></span>` +
            `<span class="meet-dot"></span>` +
            `<span class="meet-name" data-testid="meet-station-label">${esc(d.meet.name)}</span>`,
        }),
      }).addTo(result);
    },

    clear() {
      result.clearLayers();
      delete container.dataset.routeMotion;
    },
  };

  function drawRoute(f: DrawnFriend, animate: boolean): void {
    const legs = f.route.legs.map((leg) => {
      const common = {
        pane: 'routes',
        interactive: false,
        lineCap: 'round' as const,
        lineJoin: 'round' as const,
      };
      // A wide translucent glow, the line's colour, and a thin white core.
      const halo = L.polyline(leg.shape, { ...common, color: leg.color, weight: 18, opacity: 0.26, className: `route route-halo route-${leg.line}` });
      const band = L.polyline(leg.shape, { ...common, color: leg.color, weight: 6.5, opacity: 0.95, className: `route route-band route-${leg.line}` });
      const core = L.polyline(leg.shape, { ...common, color: '#FFFFFF', weight: 1.6, opacity: 0.9, className: `route route-core route-${leg.line}` });
      const paths = [halo, band, core].map((p) => {
        p.addTo(result);
        const el = p.getElement() as SVGPathElement;
        el.dataset.line = leg.line;
        el.dataset.friend = String(f.index);
        return el;
      });
      return { paths, length: paths[1].getTotalLength() };
    });
    if (!animate) return;

    // Draw the legs one after another, each for its share of DRAW_MS.
    const total = legs.reduce((n, l) => n + l.length, 0) || 1;
    let delay = 0;
    for (const leg of legs) {
      const ms = (DRAW_MS * leg.length) / total;
      for (const el of leg.paths) {
        const len = Math.ceil(leg.length) + 1;
        el.style.strokeDasharray = `${len}`;
        el.style.setProperty('--len', `${len}`);
        el.style.setProperty('--d', `${Math.round(delay)}ms`);
        el.style.setProperty('--dur', `${Math.max(1, Math.round(ms))}ms`);
        el.classList.add('route-draw');
        el.addEventListener('animationend', () => endDraw(el), { once: true });
      }
      delay += ms;
    }
  }
}

/** Take the draw-in off a path, so later zooms redraw it whole. */
function endDraw(el: SVGPathElement): void {
  el.classList.remove('route-draw');
  el.style.removeProperty('stroke-dasharray');
  el.style.removeProperty('--len');
  el.style.removeProperty('--d');
  el.style.removeProperty('--dur');
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
