import { expect, test, type Page } from '@playwright/test';
import { LINES, type LineId } from '../../src/lib/types';
import { meetStation, meetStationOnMap, pickStart, pressFind, stationBox } from './helpers';

// Group "lrt-west-east" from tests/fixtures/groups.json: Fernvale (Sengkang LRT),
// Clementi and Bedok. Expected stations and minutes are the fixture's, derived
// with the Floyd-Warshall reference in src/lib/meet-groups.test.ts; the
// Farrer Park minutes are also summed by hand in that file.
async function findFor(page: Page, starts: string[]): Promise<void> {
  await page.goto('./');
  await expect(stationBox(page, 0)).toBeEnabled();
  for (let i = 0; i < starts.length; i++) {
    if (i >= 2) await page.getByTestId('add-friend').click();
    await pickStart(page, i, starts[i]);
  }
  await pressFind(page);
  await expect(page.getByTestId('result')).toBeVisible();
}

/** The lines of friend `i`'s route on the map, in order, from the coloured band of each leg. */
async function routeLines(page: Page, i: number): Promise<string[]> {
  return page.locator(`#map path.route-band[data-friend="${i}"]`).evaluateAll((els) => els.map((e) => e.getAttribute('data-line')!));
}

/** Every coloured route path on the map has its line's official colour. */
async function expectLineColours(page: Page): Promise<void> {
  const paths = await page
    .locator('#map path.route-band, #map path.route-halo')
    .evaluateAll((els) => els.map((e) => [e.getAttribute('data-line'), e.getAttribute('stroke')]));
  expect(paths.length).toBeGreaterThan(0);
  for (const [line, stroke] of paths) expect(stroke?.toUpperCase(), String(line)).toBe(LINES[line as LineId].color.toUpperCase());
}

async function chipNames(page: Page): Promise<string[]> {
  return Promise.all([0, 1, 2].map((k) => page.getByTestId(`choice-${k}`).locator('b').innerText()));
}

test('routes: top 3 on the real network, with each route in its line colours and the trip details', async ({ page }) => {
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);

  expect(await chipNames(page)).toEqual(['Farrer Park', 'Lorong Chuan', 'Boon Keng']);
  await expect(page.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('choice-1')).toHaveAttribute('aria-selected', 'false');
  await expect(meetStation(page)).toHaveText('Farrer Park');
  await expect(meetStationOnMap(page)).toHaveText('Farrer Park');
  await expect(page.getByTestId('rule-max')).toHaveAttribute('aria-pressed', 'true');

  // Farrer Park: 31.9, 32.6 and 32.2 min. Shown as whole minutes, always "about".
  await expect(page.getByTestId('trip-minutes-0')).toHaveText('about 32 min');
  await expect(page.getByTestId('trip-minutes-1')).toHaveText('about 33 min');
  await expect(page.getByTestId('trip-minutes-2')).toHaveText('about 32 min');
  await expect(page.getByTestId('longest')).toHaveText('Longest trip about 33 min');
  await expect(page.getByTestId('total')).toHaveText('Total about 1 h 37 min');
  await expect(page.getByTestId('arrival-gap')).toHaveText('Everyone arrives within about 1 min of each other.');
  // Clementi has the longest trip, and its row says so.
  await expect(page.getByTestId('trip-1')).toHaveClass(/\blongest\b/);
  await expect(page.getByTestId('trip-1')).toContainText('longest');
  await expect(page.getByTestId('trip-0')).not.toHaveClass(/\blongest\b/);
  // Stops and changes.
  await expect(page.getByTestId('trip-0')).toContainText('Sengkang LRT to Sengkang, then NEL to Farrer Park · 12 stops · 1 change');
  await expect(page.getByTestId('trip-1')).toContainText('EWL to Outram Park, then NEL to Farrer Park · 12 stops · 1 change');
  await expect(page.getByTestId('trip-2')).toContainText(
    'EWL to Bugis, then DTL to Little India, then NEL to Farrer Park · 10 stops · 2 changes',
  );
  // A bar per friend in the friend's colour.
  for (const i of [0, 1, 2]) {
    const friendColour = await page.getByTestId(`friend-${i}`).getByTestId('friend-color').evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(page.getByTestId(`trip-${i}`).locator('.bar i')).toHaveCSS('background-color', friendColour);
  }
  // Every estimate says "about".
  for (const id of ['longest', 'total', 'arrival-gap', 'trip-minutes-0', 'trip-minutes-1', 'trip-minutes-2']) {
    await expect(page.getByTestId(id)).toContainText('about');
  }
  await expect(page.getByTestId('about')).toContainText('LTA DataMall (Singapore Open Data Licence)');
  await expect(page.getByTestId('about')).toContainText('© OpenStreetMap contributors');

  // Each friend's route, leg by leg, in its line colours.
  expect(await routeLines(page, 0)).toEqual(['SKLRT', 'NEL']);
  expect(await routeLines(page, 1)).toEqual(['EWL', 'NEL']);
  expect(await routeLines(page, 2)).toEqual(['EWL', 'DTL', 'NEL']);
  await expectLineColours(page);
  // The whole network is drawn faintly underneath.
  expect(await page.locator('#map path.net-line').count()).toBe(213);
});

test('routes: picking station 2 or 3 redraws every route and updates the panel', async ({ page }) => {
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  const before = await page.locator('#map path.route-band').evaluateAll((els) => els.map((e) => e.getAttribute('d')));

  await page.getByTestId('choice-1').click();
  await expect(page.getByTestId('choice-1')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'false');
  await expect(meetStation(page)).toHaveText('Lorong Chuan');
  await expect(meetStationOnMap(page)).toHaveText('Lorong Chuan');
  // 30.4, 30.4 and 25.2 min.
  await expect(page.getByTestId('trip-minutes-0')).toHaveText('about 30 min');
  await expect(page.getByTestId('trip-minutes-1')).toHaveText('about 30 min');
  await expect(page.getByTestId('trip-minutes-2')).toHaveText('about 25 min');
  await expect(page.getByTestId('arrival-gap')).toHaveText('Everyone arrives within about 5 min of each other.');
  expect(await routeLines(page, 0)).toEqual(['SKLRT', 'NEL', 'CCL']);
  expect(await routeLines(page, 1)).toEqual(['EWL', 'CCL']);
  expect(await routeLines(page, 2)).toEqual(['EWL', 'CCL']);
  await expectLineColours(page);
  const after = await page.locator('#map path.route-band').evaluateAll((els) => els.map((e) => e.getAttribute('d')));
  expect(after).not.toEqual(before);

  // Arrow keys move along the switcher too.
  await page.getByTestId('choice-1').press('ArrowRight');
  await expect(page.getByTestId('choice-2')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('choice-2')).toBeFocused();
  await expect(meetStation(page)).toHaveText('Boon Keng');
  await expect(meetStationOnMap(page)).toHaveText('Boon Keng');
  await expect(page.getByTestId('trip-minutes-1')).toHaveText('about 35 min');
  expect(await routeLines(page, 0)).toEqual(['SKLRT', 'NEL']);
  expect(await routeLines(page, 1)).toEqual(['EWL', 'NEL']);
  expect(await routeLines(page, 2)).toEqual(['EWL', 'DTL', 'NEL']);
  await expectLineColours(page);
});

test('routes: "Total travel" ranks by total minutes, and switching back restores the order', async ({ page }) => {
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  const maxOrder = ['Farrer Park', 'Lorong Chuan', 'Boon Keng'];
  expect(await chipNames(page)).toEqual(maxOrder);
  await page.getByTestId('choice-2').click();

  await page.getByTestId('rule-sum').click();
  await expect(page.getByTestId('rule-sum')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('rule-max')).toHaveAttribute('aria-pressed', 'false');
  await expect(meetStation(page)).toHaveText('Serangoon');
  expect(await chipNames(page)).toEqual(['Serangoon', 'Paya Lebar', 'Lorong Chuan']);
  await expect(page.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'true');
  // Serangoon: 23.2 + 32.6 + 23 = 78.8 min in all; shown from the rounded rows 23 + 33 + 23.
  await expect(page.getByTestId('total')).toHaveText('Total about 1 h 19 min');
  await expect(page.getByTestId('choice-0')).toContainText('total about 1 h 19 min');
  expect(await routeLines(page, 1)).toEqual(['EWL', 'CCL']);
  await expectLineColours(page);

  await page.getByTestId('rule-max').click();
  await expect(page.getByTestId('rule-max')).toHaveAttribute('aria-pressed', 'true');
  await expect(meetStation(page)).toHaveText('Farrer Park');
  expect(await chipNames(page)).toEqual(maxOrder);
  await expect(page.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('choice-0')).toContainText('longest trip about 33 min');
});

test('routes: 6 friends, and a friend already at the meeting station is "here"', async ({ page }) => {
  // Group "six-with-one-at-the-answer" from tests/fixtures/groups.json.
  await findFor(page, ['Woodlands', 'Punggol', 'Tampines', 'Boon Lay', 'Marina Bay', 'Caldecott']);
  expect(await chipNames(page)).toEqual(['Outram Park', 'Marymount', 'Caldecott']);
  await expect(page.getByTestId('trips').getByRole('listitem')).toHaveCount(6);

  await page.getByTestId('rule-sum').click();
  expect(await chipNames(page)).toEqual(['Caldecott', 'Bishan', 'Outram Park']);
  await expect(meetStation(page)).toHaveText('Caldecott');
  await expect(page.getByTestId('trip-minutes-5')).toHaveText("0 min · you're here");
  await expect(page.locator('#map path.route[data-friend="5"]')).toHaveCount(0);
  // Tampines has the longest trip: 35.8 min.
  await expect(page.getByTestId('trip-2')).toHaveClass(/\blongest\b/);
  await expect(page.getByTestId('longest')).toHaveText('Longest trip about 36 min');
  for (const i of [0, 1, 2, 3, 4]) expect((await routeLines(page, i)).length).toBeGreaterThan(0);
  await expectLineColours(page);
});

test('routes: routes draw in, and with reduced motion they appear without animation', async ({ page }) => {
  await findFor(page, ['Woodlands', 'Novena']);
  await expect(page.locator('#map')).toHaveAttribute('data-route-motion', 'draw');
  await expect(page.locator('#map .meet-bloom')).toHaveClass(/bloom-in/);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await findFor(page, ['Woodlands', 'Novena']);
  await expect(meetStation(page)).toHaveText('Caldecott');
  await expect(page.locator('#map')).toHaveAttribute('data-route-motion', 'none');
  const paths = page.locator('#map path.route');
  expect(await paths.count()).toBeGreaterThan(0);
  const animated = await paths.evaluateAll((els) =>
    els.filter((e) => e.classList.contains('route-draw') || e.getAnimations().length > 0 || (e as SVGElement).style.strokeDasharray).length,
  );
  expect(animated).toBe(0);
  await expect(page.locator('#map .meet-bloom')).not.toHaveClass(/bloom-in/);
  expect(await page.locator('#map .meet-bloom').evaluate((e) => e.getAnimations().length)).toBe(0);

  // Switching stations does not animate either.
  await page.getByTestId('choice-1').click();
  await expect(page.locator('#map')).toHaveAttribute('data-route-motion', 'none');
  expect(await paths.evaluateAll((els) => els.filter((e) => e.getAnimations().length > 0).length)).toBe(0);
});
