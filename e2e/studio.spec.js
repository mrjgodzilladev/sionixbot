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
    if (await menu.isVisible()) await menu.click();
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
