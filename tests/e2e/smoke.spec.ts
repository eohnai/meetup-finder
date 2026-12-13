import { expect, test } from '@playwright/test';

test('smoke: page loads and a OneMap tile appears', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('#map.leaflet-container')).toBeVisible();
  await expect(page.locator('img.leaflet-tile-loaded').first()).toBeVisible({ timeout: 20_000 });
  const src = await page.locator('img.leaflet-tile-loaded').first().getAttribute('src');
  expect(src).toContain('onemap.gov.sg/maps/tiles/Night/');
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OneMap');
});
