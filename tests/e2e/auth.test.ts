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
	for (const name of ['People', 'Import', 'Print', 'Templates', 'Admin']) {
		await expect(page.getByRole('navigation').getByRole('link', { name, exact: true })).toBeVisible();
	}
	// The menu needs the page's script, so a click before it loads does nothing.
	const signOut = page.getByRole('button', { name: 'Sign out' });
	await expect(async () => {
		if (!(await signOut.isVisible())) await page.getByRole('button', { name: 'Account' }).click();
		await expect(signOut).toBeVisible({ timeout: 500 });
	}).toPass();
	await signOut.click();
	await expect(page.getByText('Signed out.')).toBeVisible();
});
