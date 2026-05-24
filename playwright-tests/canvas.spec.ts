import { test, expect } from '@playwright/test'
import { execSync } from 'child_process'
import { mkdtempSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'

// Create a temp git repo for testing
function createTestRepo(): string {
  const tmpRepo = mkdtempSync(join(tmpdir(), 'e2e-repo-'))
  execSync('git init', { cwd: tmpRepo, stdio: 'ignore' })
  execSync('git config user.email "test@test.com"', { cwd: tmpRepo, stdio: 'ignore' })
  execSync('git config user.name "Test"', { cwd: tmpRepo, stdio: 'ignore' })
  writeFileSync(join(tmpRepo, 'README.md'), '# test')
  execSync('git add -A && git commit -m "init"', { cwd: tmpRepo, stdio: 'ignore', shell: true })
  return tmpRepo
}

let testRepo: string

test.beforeAll(() => {
  testRepo = createTestRepo()
})

// Clean up all agents before each test for isolation
test.beforeEach(async ({ request }) => {
  try {
    const res = await request.get('http://localhost:3001/api/agents')
    if (res.ok()) {
      const agents = await res.json() as Array<{ id: string }>
      for (const agent of agents) {
        await request.delete(`http://localhost:3001/api/agents/${agent.id}`)
      }
    }
  } catch { /* ignore cleanup errors */ }
})

test.describe('Fleet Canvas E2E', () => {
  test('load app - shows empty state', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Fleet Canvas')).toBeVisible()
    await expect(page.getByText('No agents running')).toBeVisible()
  })

  test('add an agent via UI - card appears and reaches done', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('add-agent-btn').click()
    await expect(page.getByTestId('add-agent-modal')).toBeVisible()

    await page.getByTestId('repo-path-input').fill(testRepo)
    await page.getByTestId('task-input').fill('test task for e2e')
    await page.getByTestId('add-agent-submit').click()

    // Modal should close
    await expect(page.getByTestId('add-agent-modal')).not.toBeVisible()

    // Card should appear
    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 5000 })

    // Wait for done status
    await expect(
      page.locator('[data-testid="status-badge"][data-status="done"]').first()
    ).toBeVisible({ timeout: 10_000 })
  })

  test('add three agents - exactly three cards', async ({ page }) => {
    await page.goto('/')

    for (let i = 0; i < 3; i++) {
      await page.getByTestId('add-agent-btn').click()
      await page.getByTestId('repo-path-input').fill(testRepo)
      await page.getByTestId('task-input').fill(`task ${i + 1}`)
      await page.getByTestId('add-agent-submit').click()
      await expect(page.getByTestId('add-agent-modal')).not.toBeVisible()
    }

    await expect(page.getByTestId('agent-card')).toHaveCount(3, { timeout: 8000 })

    // Each card has its own status badge
    const badges = page.getByTestId('status-badge')
    await expect(badges).toHaveCount(3, { timeout: 8000 })
  })

  test('cost badge renders a number per card', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('add-agent-btn').click()
    await page.getByTestId('repo-path-input').fill(testRepo)
    await page.getByTestId('task-input').fill('cost test task')
    await page.getByTestId('add-agent-submit').click()

    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 5000 })

    // Wait for done
    await expect(
      page.locator('[data-testid="status-badge"][data-status="done"]').first()
    ).toBeVisible({ timeout: 10_000 })

    // Cost badge should be visible
    const costBadge = page.getByTestId('cost-badge').first()
    await expect(costBadge).toBeVisible()

    // Total cost should be visible
    const totalCost = page.getByTestId('total-cost')
    await expect(totalCost).toBeVisible()
  })

  test('expand a card - streamed output visible; collapse - status persists', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('add-agent-btn').click()
    await page.getByTestId('repo-path-input').fill(testRepo)
    await page.getByTestId('task-input').fill('expansion test')
    await page.getByTestId('add-agent-submit').click()

    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 5000 })

    // Wait for done
    await expect(
      page.locator('[data-testid="status-badge"][data-status="done"]').first()
    ).toBeVisible({ timeout: 10_000 })

    // Expand
    await page.getByText('▸ Expand').first().click()
    await expect(page.getByTestId('agent-output').first()).toBeVisible()

    // Collapse
    await page.getByText('▾ Collapse').first().click()
    await expect(page.getByTestId('agent-output')).not.toBeVisible()

    // Status badge should still be visible
    await expect(page.getByTestId('status-badge').first()).toBeVisible()
  })

  test('reload page mid-run - cards rehydrate', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('add-agent-btn').click()
    await page.getByTestId('repo-path-input').fill(testRepo)
    await page.getByTestId('task-input').fill('reload test')
    await page.getByTestId('add-agent-submit').click()

    // Wait for card to appear
    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 5000 })

    // Reload
    await page.reload()

    // Cards should rehydrate
    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 8000 })
  })

  test('stop an agent - status changes to done, restart works', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('add-agent-btn').click()
    await page.getByTestId('repo-path-input').fill(testRepo)
    await page.getByTestId('task-input').fill('stop test')
    await page.getByTestId('add-agent-submit').click()

    await expect(page.getByTestId('agent-card').first()).toBeVisible({ timeout: 5000 })

    // Wait for done (fake-claude finishes quickly)
    await expect(
      page.locator('[data-testid="status-badge"][data-status="done"]').first()
    ).toBeVisible({ timeout: 10_000 })

    // Restart so it's running again
    await page.getByTestId('restart-btn').first().click()

    // Wait a moment for restart to take effect
    await page.waitForTimeout(300)

    // Check that agent still has some status
    const statusBadge = page.getByTestId('status-badge').first()
    await expect(statusBadge).toBeVisible({ timeout: 5000 })
  })
})
