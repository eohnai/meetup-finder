// Page helpers for e2e tests. When the station picker or the data changes,
// re-point these helpers and keep the tests as they are.
import { expect, type Locator, type Page } from '@playwright/test';

/** The station search box for friend `index` (0-based, in list order). */
export function stationBox(page: Page, index: number): Locator {
  return page.getByTestId(`start-${index}`);
}

/** The suggestion for `stationName` in friend `index`'s list. */
export function suggestion(page: Page, index: number, stationName: string): Locator {
  return page
    .getByTestId(`suggestions-${index}`)
    .getByRole('option')
    .filter({ has: page.locator('.opt-name').getByText(stationName, { exact: true }) });
}

/** Choose the starting station for friend `index` (0-based): type its name and choose the suggestion. */
export async function pickStart(page: Page, index: number, stationName: string): Promise<void> {
  const box = stationBox(page, index);
  await box.fill(stationName);
  await suggestion(page, index, stationName).click();
  await expect(box).toHaveValue(stationName);
}

/**
 * Press the Find button. A disabled Find cannot be pressed: the click is sent
 * anyway, as a user's would be, and does nothing.
 */
export async function pressFind(page: Page): Promise<void> {
  const find = page.getByTestId('find');
  await find.click({ force: await find.isDisabled() });
}

/** The name of the meeting station in the results. */
export function meetStation(page: Page): Locator {
  return page.getByTestId('meet-station');
}

/** The meeting-station label on the map. */
export function meetStationOnMap(page: Page): Locator {
  return page.locator('#map').getByTestId('meet-station-label');
}
