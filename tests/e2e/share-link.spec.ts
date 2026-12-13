import { expect, test, type Page } from '@playwright/test';
import { meetStation, pickStart, pressFind, stationBox } from './helpers';

// Group "lrt-west-east" from tests/fixtures/groups.json: Fernvale (SW5),
// Clementi (EW23) and Bedok (EW5). Top 3 for Total travel: Serangoon,
// Paya Lebar, Lorong Chuan (CC14).
const FRIENDS = [
  { name: 'Ian Hoe', station: 'Fernvale', code: 'SW5' },
  { name: 'Lee, Mei', station: 'Clementi', code: 'EW23' },
  { name: 'Bo: 🍜 & co', station: 'Bedok', code: 'EW5' },
];

async function chipNames(page: Page): Promise<string[]> {
  return Promise.all([0, 1, 2].map((k) => page.getByTestId(`choice-${k}`).locator('b').innerText()));
}

async function friendNames(page: Page): Promise<string[]> {
  const n = Number(await page.getByTestId('friend-count').innerText());
  return Promise.all(Array.from({ length: n }, (_, i) => page.getByTestId(`name-${i}`).inputValue()));
}

async function startValues(page: Page): Promise<string[]> {
  const n = Number(await page.getByTestId('friend-count').innerText());
  return Promise.all(Array.from({ length: n }, (_, i) => stationBox(page, i).inputValue()));
}

test('share-link: Copy link copies the friends, rule and chosen station, and the link opens the same result', async ({
  page,
  context,
  browser,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  await expect(stationBox(page, 0)).toBeEnabled();
  await expect(page.getByTestId('copy-link')).toBeDisabled();

  for (let i = 0; i < FRIENDS.length; i++) {
    if (i >= 2) await page.getByTestId('add-friend').click();
    await page.getByTestId(`name-${i}`).fill(FRIENDS[i].name);
    await pickStart(page, i, FRIENDS[i].station);
  }
  await pressFind(page);
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByTestId('rule-sum').click();
  await page.getByTestId('choice-2').click();
  await expect(meetStation(page)).toHaveText('Lorong Chuan');
  const chips = await chipNames(page);
  expect(chips).toEqual(['Serangoon', 'Paya Lebar', 'Lorong Chuan']);

  await expect(page.getByTestId('copy-link')).toBeEnabled();
  await page.getByTestId('copy-link').click();
  await expect(page.getByTestId('copy-status')).toHaveText('Link copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  // The page URL without its hash, then the state. Names are percent-encoded.
  const base = page.url().split('#')[0];
  expect(copied).toBe(`${base}#f=Ian%20Hoe:SW5,Lee%2C%20Mei:EW23,Bo%3A%20%F0%9F%8D%9C%20%26%20co:EW5&r=sum&s=CC14`);
  // The address bar holds the same state, so copying it by hand works too.
  expect(page.url()).toBe(copied);
  // "Link copied" goes away after a few seconds.
  await expect(page.getByTestId('copy-status')).toBeHidden({ timeout: 6000 });

  // A new browser, as a friend opening the link from the group chat.
  const other = await browser.newContext();
  const friend = await other.newPage();
  await friend.goto(copied);
  await expect(friend.getByTestId('result')).toBeVisible();
  expect(await friendNames(friend)).toEqual(FRIENDS.map((f) => f.name));
  expect(await startValues(friend)).toEqual(FRIENDS.map((f) => f.station));
  await expect(friend.getByTestId('rule-sum')).toHaveAttribute('aria-pressed', 'true');
  expect(await chipNames(friend)).toEqual(chips);
  await expect(friend.getByTestId('choice-2')).toHaveAttribute('aria-selected', 'true');
  await expect(friend.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'false');
  await expect(meetStation(friend)).toHaveText('Lorong Chuan');
  // Names show in the trip rows as typed.
  await expect(friend.getByTestId('trip-1')).toContainText('Lee, Mei');
  await expect(friend.getByTestId('trip-2')).toContainText('Bo: 🍜 & co');
  await other.close();
});

test('share-link: a link with an unknown station code opens and marks that friend "Station not found"', async ({ page }) => {
  await page.goto('./#f=Ian:SW5,Mei:ZZ99,Bo:ew5&r=max');
  await expect(page.getByTestId('result')).toBeVisible();
  await expect(page.getByTestId('station-msg-1')).toHaveText('Station not found');
  await expect(stationBox(page, 1)).toHaveValue('ZZ99');
  await expect(page.getByTestId('station-msg-0')).toBeHidden();
  await expect(page.getByTestId('station-msg-2')).toBeHidden();
  expect(await friendNames(page)).toEqual(['Ian', 'Mei', 'Bo']);
  expect(await startValues(page)).toEqual(['Fernvale', 'ZZ99', 'Bedok']);
  // Find used only the 2 friends with a known station.
  await expect(page.getByTestId('trips').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('trip-1')).toHaveCount(0);
  await expect(page.getByTestId('choice-0')).toHaveAttribute('aria-selected', 'true');
});

test('share-link: with fewer than 2 known stations the page opens and says what is missing', async ({ page }) => {
  await page.goto('./#f=Ian:SW5,Mei:ZZ99&r=max&s=NE8');
  await expect(page.getByTestId('station-msg-1')).toHaveText('Station not found');
  await expect(page.getByTestId('find-reason')).toHaveText('Pick a starting station for 1 more friend.');
  await expect(page.getByTestId('result')).toBeHidden();
  await expect(page.getByTestId('copy-link')).toBeDisabled();
});

test('share-link: the address bar follows the friends without adding history entries', async ({ page }) => {
  await page.goto('./');
  await expect(stationBox(page, 0)).toBeEnabled();
  const length = await page.evaluate(() => history.length);
  await page.getByTestId('name-0').fill('Ian, 2:30 = 😀');
  await pickStart(page, 0, 'Woodlands');
  await pickStart(page, 1, 'Novena');
  expect(page.url()).toMatch(/#f=Ian%2C%202%3A30%20%3D%20%F0%9F%98%80:NS9,:NS20&r=max$/);
  await pressFind(page);
  await expect(meetStation(page)).toHaveText('Caldecott');
  expect(page.url()).toMatch(/#f=Ian%2C%202%3A30%20%3D%20%F0%9F%98%80:NS9,:NS20&r=max&s=CC17$/);
  expect(await page.evaluate(() => history.length)).toBe(length);

  // Reloading the page keeps everything.
  await page.reload();
  await expect(meetStation(page)).toHaveText('Caldecott');
  expect(await friendNames(page)).toEqual(['Ian, 2:30 = 😀', '']);
});

test('share-link: when the clipboard is refused, the link shows in a field to copy by hand', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) },
    });
  });
  await page.goto('./#f=A:NS9,B:NS20');
  await expect(meetStation(page)).toHaveText('Caldecott');
  await page.getByTestId('copy-link').click();
  const field = page.getByTestId('copy-field');
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  expect(await field.inputValue()).toBe(page.url().split('#')[0] + '#f=A:NS9,B:NS20&r=max&s=CC17');
  await expect(page.getByTestId('copy-status')).toHaveText('Copy the link below.');
  // The whole link is selected, ready to copy.
  const value = await field.inputValue();
  expect(await field.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, value.length]);
});
