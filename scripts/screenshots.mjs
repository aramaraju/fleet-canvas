// requires: backend running + frontend running
/**
 * screenshots.mjs — Captures README screenshots for fleet-canvas.
 *
 * Manages server processes internally. Run with:
 *   node scripts/screenshots.mjs
 *
 * Saves to: assets/screenshots/{main,blocked,cost}.png
 */

import { chromium } from 'playwright'
import { spawn, execSync } from 'child_process'
import { mkdtempSync, writeFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { tmpdir } from 'os'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const OUT_DIR = join(ROOT, 'assets', 'screenshots')
const FAKE_CLAUDE = join(ROOT, 'scripts', 'fake-claude.mjs')
const NODE = process.execPath

mkdirSync(OUT_DIR, { recursive: true })

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function createTestRepo() {
  const tmpRepo = mkdtempSync(join(tmpdir(), 'fleet-canvas-ss-'))
  execSync('git init', { cwd: tmpRepo, stdio: 'ignore' })
  execSync('git config user.email "test@test.com"', { cwd: tmpRepo, stdio: 'ignore' })
  execSync('git config user.name "Test"', { cwd: tmpRepo, stdio: 'ignore' })
  writeFileSync(join(tmpRepo, 'README.md'), '# test')
  execSync('git add -A && git commit -m "init"', { cwd: tmpRepo, stdio: 'ignore', shell: true })
  return tmpRepo
}

function startBackend(mode, port = 3001) {
  const agentCmd = `${NODE} ${FAKE_CLAUDE} --mode=${mode}`
  const proc = spawn(NODE, ['--experimental-vm-modules', 'server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), CANVAS_AGENT_CMD: agentCmd },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  proc.stdout.on('data', d => process.stdout.write(`[backend:${mode}] ${d}`))
  proc.stderr.on('data', d => process.stderr.write(`[backend:${mode}:err] ${d}`))
  return proc
}

function startFrontend(port = 5173) {
  const proc = spawn(
    join(ROOT, 'node_modules/.bin/vite'),
    ['--port', String(port), '--strictPort'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  proc.stdout.on('data', d => process.stdout.write(`[frontend] ${d}`))
  proc.stderr.on('data', d => process.stderr.write(`[frontend:err] ${d}`))
  return proc
}

async function waitForUrl(url, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) })
      if (res.ok || res.status < 500) return
    } catch { /* not ready */ }
    await delay(400)
  }
  throw new Error(`Timed out waiting for ${url}`)
}

async function addAgent(apiBase, repoPath, task) {
  const res = await fetch(`${apiBase}/api/agents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoPath, task }),
  })
  if (!res.ok) throw new Error(`Failed to add agent: ${await res.text()}`)
  return res.json()
}

function killProc(proc) {
  try { proc.kill('SIGTERM') } catch { /* ignore */ }
}

async function runPhase({ mode, agentTasks, screenshotPaths, waitForSelector, beforeScreenshot }) {
  const API = 'http://localhost:3001'
  const FRONTEND = 'http://localhost:5173'

  const backend = startBackend(mode, 3001)
  await waitForUrl(`${API}/api/agents`)
  console.log(`Backend ready (mode=${mode})`)

  const frontend = startFrontend(5173)
  await waitForUrl(FRONTEND)
  console.log('Frontend ready')

  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ viewport: { width: 1400, height: 860 } })
  const page = await context.newPage()

  try {
    // Add all agents
    for (const task of agentTasks) {
      await addAgent(API, task.repoPath, task.task)
      await delay(150)
    }

    await page.goto(FRONTEND)
    await page.waitForSelector('[data-testid="agent-card"]', { timeout: 20000 })
    console.log('Agent cards visible')

    if (waitForSelector) {
      await page.waitForSelector(waitForSelector, { timeout: 20000 }).catch(() => {
        console.log(`Selector "${waitForSelector}" not found, continuing...`)
      })
    }

    if (beforeScreenshot) await beforeScreenshot(page)

    for (const { path: outPath, fn } of screenshotPaths) {
      await fn(page, outPath)
      console.log('Saved:', outPath)
    }
  } finally {
    await browser.close()
    killProc(frontend)
    killProc(backend)
    await delay(1500) // let ports free up
  }
}

async function main() {
  console.log('Creating test repo...')
  const testRepo = createTestRepo()
  console.log('Test repo:', testRepo)

  // Kill anything on these ports first
  try {
    execSync('lsof -ti:3001,5173 | xargs kill -9 2>/dev/null; true', { shell: true, stdio: 'ignore' })
  } catch { /* ignore */ }
  await delay(500)

  const task1 = { repoPath: testRepo, task: 'Refactor auth module — migrate to JWT, update session handling' }
  const task2 = { repoPath: testRepo, task: 'Add unit tests for payment service with Stripe mock integration' }
  const task3 = { repoPath: testRepo, task: 'Update API docs: fix missing endpoints and improve descriptions' }

  // ── Phase 1: blocked mode → main.png + blocked.png ───────────────────────
  console.log('\n═══ Phase 1: blocked mode (main + blocked screenshots) ═══')
  await runPhase({
    mode: 'blocked',
    agentTasks: [task1, task2, task3],
    waitForSelector: '[data-testid="status-badge"][data-status="blocked"]',
    beforeScreenshot: async (page) => {
      await delay(2000) // let UI settle
      await page.evaluate(() => window.scrollTo(0, 0))
    },
    screenshotPaths: [
      {
        path: join(OUT_DIR, 'main.png'),
        fn: async (page, outPath) => {
          await page.screenshot({ path: outPath, fullPage: false })
        },
      },
      {
        path: join(OUT_DIR, 'blocked.png'),
        fn: async (page, outPath) => {
          // Scroll to show the blocked banner prominently
          const blockedCard = page.locator('[data-testid="agent-card"][data-status="blocked"]').first()
          const count = await blockedCard.count()
          if (count > 0) await blockedCard.scrollIntoViewIfNeeded()
          await page.screenshot({ path: outPath, fullPage: false })
        },
      },
    ],
  })

  // ── Phase 2: done mode → cost.png ─────────────────────────────────────────
  console.log('\n═══ Phase 2: done mode (cost screenshot) ═══')

  try {
    execSync('lsof -ti:3001,5173 | xargs kill -9 2>/dev/null; true', { shell: true, stdio: 'ignore' })
  } catch { /* ignore */ }
  await delay(500)

  const task4 = { repoPath: testRepo, task: 'Implement dark mode toggle with system preference detection' }
  const task5 = { repoPath: testRepo, task: 'Optimize DB queries for reporting dashboard — fix N+1 queries' }
  const task6 = { repoPath: testRepo, task: 'Add rate limiting middleware to all public API endpoints' }

  await runPhase({
    mode: 'done',
    agentTasks: [task4, task5, task6],
    waitForSelector: '[data-testid="cost-badge"]',
    beforeScreenshot: async (page) => {
      // Wait for cost badges to appear
      let found = false
      for (let i = 0; i < 40; i++) {
        const count = await page.locator('[data-testid="cost-badge"]').count()
        if (count > 0) { found = true; break }
        await delay(300)
      }
      console.log('Cost badges found:', found)
      await delay(500)
      await page.evaluate(() => window.scrollTo(0, 0))
    },
    screenshotPaths: [
      {
        path: join(OUT_DIR, 'cost.png'),
        fn: async (page, outPath) => {
          await page.screenshot({ path: outPath, fullPage: false })
        },
      },
    ],
  })

  console.log('\nAll screenshots saved to:', OUT_DIR)
}

main().catch(err => {
  console.error('\nFailed:', err)
  process.exit(1)
})
