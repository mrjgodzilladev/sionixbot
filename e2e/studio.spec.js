const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { expect, test } = require('@playwright/test');

test('desktop e mobile operam a demonstração e salvam a configuração', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
    await page.goto('/');
    await expect(page.getByText('Demonstração', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Farol da Enseada' })).toBeVisible();
    await page.getByRole('button', { name: 'Reiniciar demonstração' }).click();
    await expect(page.getByRole('status')).toHaveText('Dados fictícios reiniciados.');
    await expect(page.getByRole('link', { name: 'Tickets abertos 2' })).toBeVisible();
    await page.getByRole('button', { name: 'Tema escuro' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const directory = process.env.SCREENSHOT_DIR;
    if (directory) {
        mkdirSync(directory, { recursive: true });
        await page.screenshot({ path: join(directory, `studio-${info.project.name}.png`), fullPage: true });
    }
    const menu = page.getByRole('button', { name: 'Módulos' });
    const targetLink = page.getByRole('navigation').getByRole('link', { name: 'Setup Studio' });
    await expect.poll(async () => await targetLink.isVisible() || await menu.isVisible()).toBe(true);
    if (await menu.isVisible()) await menu.click();
    await expect(targetLink).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Setup Studio' }).click();
    await page.getByLabel('Prefixo dos comandos').fill('??');
    await page.getByLabel('Canal de boas-vindas').selectOption({ label: 'boas-vindas' });
    await page.getByLabel('Enviar boas-vindas no canal').check();
    await page.getByText('Prévia das alterações').click();
    await expect(page.getByText('Prefixo: ??', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Salvar configuração' }).click();
    await expect(page.getByRole('status')).toHaveText('Configuração salva.');
    await expect(page.getByLabel('Prefixo dos comandos')).toHaveValue('??');
    await page.getByRole('navigation').getByRole('link', { name: 'Tickets', exact: true }).click();
    await expect(page.getByRole('cell', { name: 'Suporte' })).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('row').filter({ hasText: 'Suporte' }).getByRole('button', { name: 'Encerrar ticket' }).click();
    await expect(page.getByRole('status')).toHaveText('Ticket encerrado.');
    await expect(page.getByRole('row').filter({ hasText: 'Suporte' })).toContainText('fechado');
    await page.getByRole('navigation').getByRole('link', { name: 'Enquetes' }).click();
    await expect(page.getByText('Nenhum registro para esta consulta.')).toBeVisible();
});

test('responsivo sem overflow horizontal em várias larguras', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Demonstração — gateway simulado')).toBeVisible();
    for (const width of [320, 360, 390, 768, 1024, 1920]) {
        await page.setViewportSize({ width, height: 800 });
        const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
        expect(fits, `overflow horizontal em ${width}px`).toBe(true);
    }
});

test('navegação por teclado: skip link foca o conteúdo; grupos do Setup visíveis', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.locator('.skip')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
    const menu = page.getByRole('button', { name: 'Módulos' });
    const targetLink = page.getByRole('navigation').getByRole('link', { name: 'Setup Studio' });
    await expect.poll(async () => await targetLink.isVisible() || await menu.isVisible()).toBe(true);
    if (await menu.isVisible()) await menu.click();
    await targetLink.click();
    await expect(page.getByRole('group', { name: 'Atendimento (tickets)' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Boas-vindas' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Moderação de mensagens' })).toBeVisible();
});

test('resposta atrasada da visão geral não sobrescreve a navegação seguinte', async ({ page }) => {
    await page.route('**/api/guilds/*/overview*', async (route) => {
        await new Promise(r => setTimeout(r, 500));
        await route.continue();
    });
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Módulos' });
    const ticketsLink = page.getByRole('navigation').getByRole('link', { name: 'Tickets', exact: true });
    await expect.poll(async () => await ticketsLink.isVisible() || await menu.isVisible()).toBe(true);
    if (await menu.isVisible()) await menu.click();
    await ticketsLink.click();
    await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
    await page.waitForTimeout(900);
    await expect(page.getByRole('heading', { name: 'Tickets' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Farol da Enseada' })).toHaveCount(0);
});
