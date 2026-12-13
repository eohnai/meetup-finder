import { expect, test, type Locator, type Page } from '@playwright/test';
import { meetStation, meetStationOnMap, pickStart, pressFind, stationBox } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  // The station boxes turn on once stations.json has loaded.
  await expect(stationBox(page, 0)).toBeEnabled();
});

test('station-picker: "bish" and "NS17" suggest Bishan, and arrow keys and Enter pick it', async ({ page }) => {
  for (const [index, query] of [[0, 'bish'], [1, 'NS17']] as const) {
    const box = stationBox(page, index);
    const list = page.getByTestId(`suggestions-${index}`);
    await box.fill(query);
    await expect(list).toBeVisible();
    await expect(box).toHaveAttribute('aria-expanded', 'true');
    const first = list.getByRole('option').first();
    await expect(first).toContainText('Bishan');
    // Line code pills in line colours: NS17 red, CC15 orange.
    await expect(first.locator('.pill', { hasText: 'NS17' })).toHaveCSS('background-color', 'rgb(212, 46, 18)');
    await expect(first.locator('.pill', { hasText: 'CC15' })).toHaveCSS('background-color', 'rgb(250, 158, 13)');

    await box.press('ArrowDown');
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await expect(box).toHaveAttribute('aria-activedescendant', (await first.getAttribute('id'))!);
    await box.press('Enter');
    await expect(box).toHaveValue('Bishan');
    await expect(list).toBeHidden();
    await expect(box).toHaveAttribute('aria-expanded', 'false');
  }
});

test('station-picker: arrow keys move through suggestions, and Escape closes them', async ({ page }) => {
  const box = stationBox(page, 0);
  const list = page.getByTestId('suggestions-0');
  await box.fill('tampines');
  await expect(list.locator('.opt-name')).toHaveText(['Tampines', 'Tampines East', 'Tampines West']);
  await expect(list.getByRole('option').first()).toHaveText('Tampines DT32 EW2');
  await box.press('ArrowDown');
  await box.press('ArrowDown');
  await box.press('ArrowDown');
  await box.press('ArrowUp');
  await expect(list.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
  await box.press('Escape');
  await expect(list).toBeHidden();
  // ArrowDown on a closed list opens it on the first suggestion.
  await box.press('ArrowDown');
  await expect(list).toBeVisible();
  await expect(list.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await box.press('ArrowDown');
  await box.press('Enter');
  await expect(box).toHaveValue('Tampines East');
});

test('station-picker: "zzz" says no station matches', async ({ page }) => {
  await stationBox(page, 0).fill('zzz');
  await expect(page.getByTestId('station-msg-0')).toHaveText('No station matches "zzz"');
  await expect(page.getByTestId('suggestions-0')).toBeHidden();
  await stationBox(page, 0).fill('zz');
  await expect(page.getByTestId('station-msg-0')).toHaveText('No station matches "zz"');
  await stationBox(page, 0).fill('');
  await expect(page.getByTestId('station-msg-0')).toBeHidden();
});

test('station-picker: a 7th friend cannot be added', async ({ page }) => {
  const add = page.getByTestId('add-friend');
  await expect(page.getByTestId('add-friend-reason')).toBeHidden();
  for (let i = 0; i < 4; i++) await add.click();
  await expect(rows(page)).toHaveCount(6);
  await expect(page.getByTestId('friend-count')).toHaveText('6');
  await expect(add).toBeDisabled();
  await expect(page.getByTestId('add-friend-reason')).toHaveText('Up to 6 friends for now.');
  await add.click({ force: true });
  await expect(rows(page)).toHaveCount(6);

  await page.getByTestId('remove-5').click();
  await expect(rows(page)).toHaveCount(5);
  await expect(add).toBeEnabled();
  await expect(page.getByTestId('add-friend-reason')).toBeHidden();
});

test('station-picker: Find is disabled with fewer than 2 friends and says why', async ({ page }) => {
  const find = page.getByTestId('find');
  const reason = page.getByTestId('find-reason');
  await expect(find).toBeDisabled();
  await expect(reason).toHaveText('Pick a starting station for at least 2 friends.');

  await pickStart(page, 0, 'Woodlands');
  await expect(find).toBeDisabled();
  await expect(reason).toHaveText('Pick a starting station for 1 more friend.');

  await page.getByTestId('remove-1').click();
  await expect(rows(page)).toHaveCount(1);
  await expect(find).toBeDisabled();
  await expect(reason).toHaveText('Add at least 2 friends to find a station.');

  await page.getByTestId('add-friend').click();
  await pickStart(page, 1, 'Novena');
  await expect(find).toBeEnabled();
  await expect(reason).toBeHidden();

  // Changing a station back to typed text takes that friend out again.
  await stationBox(page, 1).fill('Nov');
  await expect(find).toBeDisabled();
  // A full name typed and left without choosing is taken as picked.
  await stationBox(page, 1).fill('novena');
  await stationBox(page, 1).press('Tab');
  await expect(stationBox(page, 1)).toHaveValue('Novena');
  await expect(find).toBeEnabled();
});

test('station-picker: each friend keeps their colour when another is removed', async ({ page }) => {
  await page.getByTestId('add-friend').click();
  await expect(rows(page)).toHaveCount(3);
  const before = await Promise.all([0, 1, 2].map((i) => colorOf(page, i)));
  expect(new Set(before).size).toBe(3);

  await page.getByTestId('name-0').fill('Ian');
  await expect(page.getByTestId('remove-0')).toHaveAccessibleName('Remove Ian');
  await expect(page.getByTestId('remove-1')).toHaveAccessibleName('Remove Friend 2');

  await page.getByTestId('remove-1').click();
  await expect(rows(page)).toHaveCount(2);
  expect(await colorOf(page, 0)).toBe(before[0]);
  expect(await colorOf(page, 1)).toBe(before[2]);
  // The third friend keeps their own number too.
  await expect(page.getByTestId('name-1')).toHaveAttribute('placeholder', 'Friend 3');

  // Colours stay through a search.
  await pickStart(page, 0, 'Woodlands');
  await pickStart(page, 1, 'Novena');
  await pressFind(page);
  // Real network since routes: Woodlands and Novena meet at Caldecott (see meet-station.spec.ts).
  await expect(meetStation(page)).toHaveText('Caldecott');
  await expect(page.getByTestId('trips')).toContainText('Ian from Woodlands');
  await expect(page.getByTestId('trips')).toContainText('Friend 3 from Novena');
  expect(await colorOf(page, 0)).toBe(before[0]);
  expect(await colorOf(page, 1)).toBe(before[2]);
});

test('station-picker: a station off the old sample line gets a result on the real network', async ({ page }) => {
  // Since routes, Find uses the real network, so Tampines is no longer refused.
  // MacPherson: Tampines 12.7 min on the DTL, Bishan 12.7 min on the CCL (both direct),
  // and no other station has a longest trip within 3 min of it.
  await pickStart(page, 0, 'Tampines');
  await pickStart(page, 1, 'Bishan');
  await pressFind(page);
  await expect(page.getByTestId('find-error')).toBeHidden();
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(meetStation(page)).toHaveText('MacPherson');
  await expect(meetStationOnMap(page)).toHaveText('MacPherson');
  await expect(page.getByTestId('trip-minutes-0')).toHaveText('about 13 min');
  await expect(page.getByTestId('trip-minutes-1')).toHaveText('about 13 min');
});

test('station-picker: keyboard only, add 3 friends and press Find', async ({ page }) => {
  const kb = page.keyboard;
  await tabTo(page, page.getByTestId('name-0'));
  await kb.type('Ian');
  await kb.press('Tab');
  await expect(stationBox(page, 0)).toBeFocused();
  await kb.type('wood');
  await kb.press('ArrowDown');
  await kb.press('Enter');
  await expect(stationBox(page, 0)).toHaveValue('Woodlands');

  await tabTo(page, page.getByTestId('name-1'));
  await kb.type('Mei');
  await kb.press('Tab');
  await kb.type('ns 20');
  await kb.press('ArrowDown');
  await kb.press('Enter');
  await expect(stationBox(page, 1)).toHaveValue('Novena');

  await tabTo(page, page.getByTestId('add-friend'));
  await kb.press('Enter');
  await expect(page.getByTestId('name-2')).toBeFocused();
  await kb.type('Arun');
  await kb.press('Tab');
  await kb.type('bish');
  await kb.press('ArrowDown');
  await kb.press('Enter');
  await expect(stationBox(page, 2)).toHaveValue('Bishan');

  await tabTo(page, page.getByTestId('find'));
  await kb.press('Enter');
  // Real network since routes: Khatib is about 14 min from Woodlands, 18 from Novena
  // and 11 from Bishan (14.1, 18.4, 11.3 in network.json, all on the NSL). Its longest
  // trip, 18.4, is the shortest, and no station within 3 min of it has a smaller gap.
  await expect(meetStation(page)).toHaveText('Khatib');
  await expect(meetStationOnMap(page)).toBeVisible();
  const trips = page.getByTestId('trips');
  await expect(trips.getByRole('listitem')).toHaveCount(3);
  await expect(trips).toContainText('Ian from Woodlands');
  await expect(trips).toContainText('Mei from Novena');
  await expect(trips).toContainText('Arun from Bishan');
  await expect(trips).toContainText('about 18 min');
  await expect(trips).toContainText('about 14 min');
  await expect(trips).toContainText('about 11 min');
});

function rows(page: Page): Locator {
  return page.getByTestId('friends').getByRole('listitem');
}

async function colorOf(page: Page, index: number): Promise<string> {
  return page
    .getByTestId(`friend-${index}`)
    .getByTestId('friend-color')
    .evaluate((el) => getComputedStyle(el).backgroundColor);
}

/** Press Tab until `target` has focus. Uses the keyboard only. */
async function tabTo(page: Page, target: Locator, maxPresses = 40): Promise<void> {
  for (let i = 0; i < maxPresses; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}
