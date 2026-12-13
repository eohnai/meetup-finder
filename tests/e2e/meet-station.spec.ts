import { expect, test } from '@playwright/test';
import { meetStation, meetStationOnMap, pickStart, pressFind } from './helpers';

test('meet-station: Woodlands and Novena meet at the station with the shortest longest trip', async ({ page }) => {
  await page.goto('./');
  await pickStart(page, 0, 'Woodlands');
  await pickStart(page, 1, 'Novena');
  await pressFind(page);

  // Since routes, Find ranks on the real network (default rule: longest trip,
  // close calls within 3 min go to the smaller arrival gap). Checked by hand
  // from the ride minutes in public/data/network.json:
  // - Caldecott: Woodlands on the TEL 2.3 + 4.6 + 3.1 + 2.4 + 2 + 2.2 + 3 = 19.6;
  //   Novena on the NSL to Bishan 2.6 + 2.2 + 2.3 = 7.1, change 5, CCL to Caldecott 2.9 + 2.5 = 5.4, so 17.5.
  //   Longest 19.6, gap 2.1.
  // - Khatib has the shortest longest trip (Woodlands 14.1, Novena 18.4), but its
  //   gap is 4.3, and Caldecott is within 3 min of it with a smaller gap.
  // The same order comes out of the Floyd-Warshall reference in src/lib/meet-groups.test.ts.
  await expect(meetStation(page)).toHaveText('Caldecott');
  await expect(meetStationOnMap(page)).toHaveText('Caldecott');
  await expect(meetStationOnMap(page)).toBeVisible();
  await expect(page.getByTestId('trips')).toContainText('about 20 min');
  await expect(page.getByTestId('trips')).toContainText('about 18 min');
});

test('meet-station: Find asks for both stations before it searches', async ({ page }) => {
  await page.goto('./');
  await pickStart(page, 0, 'Woodlands');
  await pressFind(page);
  // Since station-picker, Find is disabled with 1 station and the reason shows
  // before the press (find-reason), not as an error after it (find-error).
  await expect(page.getByTestId('find')).toBeDisabled();
  await expect(page.getByTestId('find-reason')).toBeVisible();
  await expect(page.getByTestId('find-reason')).toHaveText('Pick a starting station for 1 more friend.');
  await expect(page.getByTestId('result')).toBeHidden();
  await expect(meetStationOnMap(page)).toHaveCount(0);
});
