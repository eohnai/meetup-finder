import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { FoodFile, FoodKind } from '../../src/lib/types';
import { meetStation, pickStart, pressFind, stationBox } from './helpers';

// The places the page should show, read straight from the data file.
const FOOD = JSON.parse(readFileSync(new URL('../../public/data/food.json', import.meta.url), 'utf8')) as FoodFile;
const KINDS: Record<FoodKind, string> = {
  'hawker centre': 'Hawker centre',
  'food court': 'Food court',
  kopitiam: 'Kopitiam',
  restaurant: 'Restaurant',
  cafe: 'Cafe',
  'fast food': 'Fast food',
};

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

/** The food panel shows exactly the places food.json has for `stationId`, in order. */
async function expectFoodFor(page: Page, stationId: string, stationName: string): Promise<void> {
  const places = FOOD.stations[stationId];
  expect(places.length, `${stationId} has places in food.json`).toBeGreaterThan(0);
  const food = page.getByTestId('food');
  await expect(food).toBeVisible();
  await expect(page.getByTestId('food-heading')).toHaveText(`Places to eat near ${stationName}`);
  const items = food.getByTestId('food-item');
  await expect(items.getByTestId('food-name')).toHaveText(places.map((p) => p.name));
  await expect(items.getByTestId('food-kind')).toHaveText(places.map((p) => KINDS[p.kind]));
  await expect(items.getByTestId('food-walk')).toHaveText(places.map((p) => `about ${p.walkMinutes} min walk`));
  await expect(page.getByTestId('food-empty')).toHaveCount(0);
}

/** Where the panels are, all measured at the same moment, so a scroll or a late font cannot skew the comparison. */
function boxes(page: Page) {
  return page.evaluate(() => {
    const box = (sel: string) => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
    };
    const items = [...document.querySelectorAll('[data-testid="food-item"]')].map((e) => e.getBoundingClientRect());
    return {
      food: box('[data-testid="food"]'),
      result: box('[data-testid="result"]'),
      finder: box('[data-testid="finder"]'),
      zoom: box('.leaflet-control-zoom'),
      tops: items.map((r) => Math.round(r.top)),
      lefts: items.map((r) => Math.round(r.left)),
    };
  });
}

test('food: hidden until the first result, then the places near the top station', async ({ page }) => {
  await page.goto('./');
  await expect(stationBox(page, 0)).toBeEnabled();
  await expect(page.getByTestId('food')).toBeHidden();

  await pickStart(page, 0, 'Fernvale');
  await pickStart(page, 1, 'Clementi');
  await page.getByTestId('add-friend').click();
  await pickStart(page, 2, 'Bedok');
  await pressFind(page);
  await expect(meetStation(page)).toHaveText('Farrer Park');
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');

  // Each place shows a name, a kind and "about N min walk", at most 8.
  const items = page.getByTestId('food-item');
  const n = await items.count();
  expect(n).toBeLessThanOrEqual(8);
  for (let i = 0; i < n; i++) {
    const item = items.nth(i);
    await expect(item.getByTestId('food-name')).not.toBeEmpty();
    await expect(item.getByTestId('food-kind')).toHaveText(/^(Hawker centre|Food court|Kopitiam|Restaurant|Cafe|Fast food)$/);
    await expect(item.getByTestId('food-walk')).toHaveText(/^about \d+ min walk$/);
  }

  // Changing a friend's station clears the result, and the food with it.
  await pickStart(page, 2, 'Tampines');
  await expect(page.getByTestId('food')).toBeHidden();
});

test('food: switching between the top 3 updates the list', async ({ page }) => {
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');
  const first = await page.getByTestId('food-name').allTextContents();

  await page.getByTestId('choice-1').click();
  await expect(meetStation(page)).toHaveText('Lorong Chuan');
  await expectFoodFor(page, 'lorong-chuan', 'Lorong Chuan');
  expect(await page.getByTestId('food-name').allTextContents()).not.toEqual(first);

  // Arrow keys move along the switcher, and the list follows.
  await page.getByTestId('choice-1').press('ArrowRight');
  await expect(meetStation(page)).toHaveText('Boon Keng');
  await expectFoodFor(page, 'boon-keng', 'Boon Keng');

  // Switching the rule picks a new top station, and the list follows.
  await page.getByTestId('rule-sum').click();
  await expect(meetStation(page)).toHaveText('Serangoon');
  await expectFoodFor(page, 'serangoon', 'Serangoon');
});

test('food: a station with no places says so', async ({ page }) => {
  expect(FOOD.stations.caldecott).toEqual([]);
  await findFor(page, ['Woodlands', 'Novena']);
  await expect(meetStation(page)).toHaveText('Caldecott');
  await expect(page.getByTestId('food-heading')).toHaveText('Places to eat near Caldecott');
  await expect(page.getByTestId('food-empty')).toHaveText('No places to eat found nearby.');
  await expect(page.getByTestId('food-empty')).toBeVisible();
  await expect(page.getByTestId('food-item')).toHaveCount(0);

  // A new Find with places brings the list back, and the empty message goes.
  await pickStart(page, 0, 'Fernvale');
  await pickStart(page, 1, 'Clementi');
  await page.getByTestId('add-friend').click();
  await pickStart(page, 2, 'Bedok');
  await pressFind(page);
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');
});

test('food: food.json loads once for every station switch', async ({ page }) => {
  const urls: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('food.json')) urls.push(r.url());
  });
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');
  await page.getByTestId('choice-1').click();
  await expectFoodFor(page, 'lorong-chuan', 'Lorong Chuan');
  await page.getByTestId('choice-2').click();
  await expectFoodFor(page, 'boon-keng', 'Boon Keng');
  expect(urls).toHaveLength(1);
});

test('food: on desktop the panel sits below the map without covering the other panels', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');
  const { food, result, finder, zoom, tops } = await boxes(page);
  // At the bottom of the window, one row of columns.
  expect(food.bottom).toBeLessThanOrEqual(800);
  expect(food.top).toBeGreaterThan(800 / 2);
  expect(new Set(tops).size).toBe(1);
  // Clear of the results panel, the friends panel and the zoom buttons.
  expect(result.bottom).toBeLessThanOrEqual(food.top);
  expect(finder.right).toBeLessThanOrEqual(food.left);
  expect(zoom.bottom).toBeLessThanOrEqual(food.top);
});

test('food: on a phone the places are a list after the results', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await findFor(page, ['Fernvale', 'Clementi', 'Bedok']);
  await expectFoodFor(page, 'farrer-park', 'Farrer Park');
  const { food, result, finder, lefts } = await boxes(page);
  expect(food.top).toBeGreaterThanOrEqual(result.bottom);
  expect(finder.top).toBeGreaterThanOrEqual(food.bottom);
  // One place per row.
  expect(new Set(lefts).size).toBe(1);
});
