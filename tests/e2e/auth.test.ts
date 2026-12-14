import { expect, test } from '@playwright/test';

test('signed-out visitors are sent to sign in', async ({ page }) => {
	await page.goto('/people');
	await expect(page).toHaveURL(/\/signin\?next=%2Fpeople/);
	await expect(page.getByRole('link', { name: 'Sign in with Microsoft' })).toBeVisible();
});

test('viewers see People but not Admin', async ({ page }) => {
	await page.goto('/signin');
	await page.getByRole('button', { name: 'Viewer' }).click();
	await expect(page.getByRole('heading', { name: 'People' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
	const res = await page.goto('/admin');
	expect(res?.status()).toBe(403);
});

test('admins see every section and can sign out', async ({ page }) => {
	await page.goto('/signin');
	await page.getByRole('button', { name: 'Admin' }).click();
	for (const name of ['People', 'Photos', 'Print queue', 'Templates', 'Admin']) {
		await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	}
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByText('Signed out.')).toBeVisible();
});
