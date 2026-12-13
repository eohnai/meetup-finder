// The food panel: up to 8 places to eat near the chosen meeting station.
// On desktop it is one row of columns below the map, and on phones a list
// after the results. It stays hidden until the first result.
import './food.css';
import { foodFor, kindLabel, walkText } from './lib/food';

export interface FoodList {
  /** Show the places near this station. */
  show(station: { id: string; name: string }): void;
  /** Hide the panel, for example when the friends change. */
  hide(): void;
}

export function createFoodList(): FoodList {
  const section = document.getElementById('food');
  const heading = section?.querySelector<HTMLElement>('[data-testid="food-heading"]');
  const list = section?.querySelector<HTMLElement>('[data-testid="food-list"]');
  const msg = section?.querySelector<HTMLElement>('.food-msg');
  if (!section || !heading || !list || !msg) throw new Error('#food or its parts missing');

  // Only the latest station's places are drawn, so a slow answer for an
  // earlier station cannot replace the current one.
  let current = '';

  // food.json loads after the page and the map, when the browser is idle,
  // so it never slows the first result. A result shown before then starts
  // the load itself.
  whenIdle(() => foodFor('').catch(() => {}));

  function setMessage(text: string, testid: string | null): void {
    msg!.textContent = text;
    msg!.hidden = text === '';
    if (testid) msg!.dataset.testid = testid;
    else delete msg!.dataset.testid;
  }

  // On desktop the row scrolls sideways when the places do not all fit.
  // data-more fades the right edge while there is more to see.
  function markOverflow(): void {
    list!.toggleAttribute('data-more', list!.scrollLeft + list!.clientWidth < list!.scrollWidth - 1);
  }
  list.addEventListener('scroll', markOverflow, { passive: true });
  new ResizeObserver(markOverflow).observe(list);

  return {
    show(station) {
      if (station.id === current) return; // already on show, or on its way
      current = station.id;
      heading.textContent = `Places to eat near ${station.name}`;
      section.hidden = false;
      section.setAttribute('aria-busy', 'true');
      // Back to the full-height list layout until the places arrive, so the
      // map's fit, which runs next, leaves room for them. The old places stay
      // until then: with the file loaded, that is before the next paint.
      list.hidden = false;
      setMessage('', null);
      foodFor(station.id).then(
        (places) => {
          if (current !== station.id) return;
          section.removeAttribute('aria-busy');
          list.replaceChildren(
            ...places.map((p) => {
              const li = document.createElement('li');
              li.className = 'food-item';
              li.dataset.testid = 'food-item';
              const name = document.createElement('b');
              name.dataset.testid = 'food-name';
              name.textContent = p.name;
              name.title = p.name;
              const kind = document.createElement('span');
              kind.dataset.testid = 'food-kind';
              kind.textContent = kindLabel(p.kind);
              const dot = document.createElement('span');
              dot.className = 'food-dot';
              dot.setAttribute('aria-hidden', 'true');
              dot.textContent = ' · ';
              const walk = document.createElement('span');
              walk.dataset.testid = 'food-walk';
              walk.textContent = walkText(p.walkMinutes);
              const meta = document.createElement('span');
              meta.className = 'food-meta';
              meta.append(kind, dot, walk);
              li.append(name, meta);
              return li;
            }),
          );
          list.hidden = places.length === 0;
          list.scrollLeft = 0;
          markOverflow();
          setMessage(places.length === 0 ? 'No places to eat found nearby.' : '', places.length === 0 ? 'food-empty' : null);
        },
        () => {
          if (current !== station.id) return;
          section.removeAttribute('aria-busy');
          list.replaceChildren();
          list.hidden = true;
          setMessage('Could not load places to eat. Reload the page to try again.', 'food-error');
          current = ''; // the next show tries again
        },
      );
    },
    hide() {
      current = '';
      section.hidden = true;
    },
  };
}

/** Run `fn` once the page has loaded and the browser has a quiet moment. */
function whenIdle(fn: () => void): void {
  const idle = () =>
    'requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 500);
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}
