import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadBackendAdminCredentials() {
  const defaults = {
    email: process.env.E2E_ADMIN_EMAIL || 'admin@stockflow.local',
    password: process.env.E2E_ADMIN_PASSWORD || 'ChangeMe123!',
  };

  if (process.env.E2E_ADMIN_EMAIL && process.env.E2E_ADMIN_PASSWORD) {
    return defaults;
  }

  const envPath = path.resolve(__dirname, '../../../backend/.env');
  if (!fs.existsSync(envPath)) {
    return defaults;
  }

  const content = fs.readFileSync(envPath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^(SEED_ADMIN_EMAIL|SEED_ADMIN_PASSWORD)=(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim().replace(/^['"]|['"]$/g, '');
    if (key === 'SEED_ADMIN_EMAIL' && !process.env.E2E_ADMIN_EMAIL) defaults.email = value;
    if (key === 'SEED_ADMIN_PASSWORD' && !process.env.E2E_ADMIN_PASSWORD) defaults.password = value;
  }

  return defaults;
}

const ADMIN = loadBackendAdminCredentials();

async function loginAsAdmin(page) {
  await page.goto('/login');
  await page.locator('#login-email').fill(ADMIN.email);
  await page.locator('#login-password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

test.describe('StockFlow E2E', () => {
  test('login, cadastro de produto, retirada, conclusão e conflito 409 INSUFFICIENT_STOCK', async ({
    page,
  }) => {
    const suffix = Date.now().toString().slice(-6);
    const sku = `E2E-${suffix}`;
    const productName = `Produto E2E ${suffix}`;
    const reasonOk = `Retirada E2E validacao ${suffix}`;
    const reasonConflict = `Conflito E2E saldo ${suffix}`;

    // 1. Login
    await loginAsAdmin(page);

    // 2. Criar produto com saldo inicial 5 e estoque mínimo 2
    await page.getByRole('button', { name: 'Estoque', exact: true }).click();
    await expect(page).toHaveURL(/\/stock$/);
    await expect(page.getByRole('heading', { name: 'Estoque' })).toBeVisible();

    await page.getByRole('button', { name: 'Novo Produto' }).click();
    await page.locator('#np-sku').fill(sku);
    await page.locator('#np-name').fill(productName);
    await page.locator('#np-qty').fill('5');
    await page.locator('#np-min').fill('2');
    await page.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(page.getByText(sku)).toBeVisible();

    // 3. Criar retirada de 2 unidades (Admin reserva imediatamente)
    await page.getByRole('button', { name: 'Retiradas', exact: true }).click();
    await expect(page).toHaveURL(/\/withdrawals$/);
    await expect(page.getByRole('heading', { name: 'Retiradas' })).toBeVisible();

    await page.getByRole('main').getByRole('button', { name: 'Nova Retirada' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const productSelect = dialog.locator('select').nth(1);
    await expect(productSelect).toBeVisible();
    const productOption = productSelect.locator('option', { hasText: sku });
    await expect(productOption).toHaveCount(1);
    const productValue = await productOption.getAttribute('value');
    await productSelect.selectOption(productValue);

    await dialog.locator('input[type="number"]').fill('2');
    await dialog.locator('#wr-reason').fill(reasonOk);
    await dialog.getByRole('button', { name: 'Confirmar Solicitação' }).click();

    await expect(dialog).toBeHidden();

    // 4. Concluir retirada na listagem
    const orderRow = page.locator('tbody tr', { hasText: reasonOk });
    await expect(orderRow).toBeVisible();
    await expect(orderRow.getByText('Reservada')).toBeVisible();

    await orderRow.getByRole('button', { name: 'Concluir' }).click();
    await expect(orderRow.getByText('Concluída')).toBeVisible();

    // 5. Tentar retirar 10 unidades (disponível atual = 3) -> erro 409 INSUFFICIENT_STOCK
    await page.getByRole('main').getByRole('button', { name: 'Nova Retirada' }).click();
    await expect(dialog).toBeVisible();

    const conflictSelect = dialog.locator('select').nth(1);
    await expect(conflictSelect.locator('option', { hasText: sku })).toHaveCount(1);
    await conflictSelect.selectOption(productValue);

    await dialog.locator('input[type="number"]').fill('10');
    await dialog.locator('#wr-reason').fill(reasonConflict);

    const [conflictResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/api/v1/withdrawals') && res.request().method() === 'POST',
      ),
      dialog.getByRole('button', { name: 'Confirmar Solicitação' }).click(),
    ]);

    expect(conflictResponse.status()).toBe(409);
    const conflictBody = await conflictResponse.json();
    expect(conflictBody.code).toBe('INSUFFICIENT_STOCK');
    await expect(dialog.getByRole('alert')).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    // 6. Logout
    await page.locator('header button[aria-haspopup="menu"]').click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/login(\?.*)?$/);
  });

  test('responsividade mobile (390x844) sem overflow horizontal', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/login');
    await expect(page.locator('#login-email')).toBeVisible();
    const loginOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(loginOverflow).toBe(true);

    await loginAsAdmin(page);
    const dashboardOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(dashboardOverflow).toBe(true);
  });
});
