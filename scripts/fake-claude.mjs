#!/usr/bin/env node
/**
 * fake-claude.mjs — Fake claude CLI for testing
 *
 * Modes (via --mode arg or FAKE_CLAUDE_MODE env):
 *   done    — emits working output then exits 0
 *   blocked — emits output then waits for input (never exits)
 *   idle    — prints some output then goes silent (never exits)
 *   crash   — exits with code 1
 */

const args = process.argv.slice(2)
const modeArg = args.find(a => a.startsWith('--mode='))
const mode = (modeArg ? modeArg.split('=')[1] : null) || process.env.FAKE_CLAUDE_MODE || 'done'

// Consume any other args (like --print and the task)
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

async function main() {
  switch (mode) {
    case 'done': {
      process.stdout.write('Analyzing task...\n')
      await delay(50)
      process.stdout.write('Reading files...\n')
      await delay(50)
      process.stdout.write('Writing solution...\n')
      await delay(50)
      process.stdout.write('Running tests...\n')
      await delay(50)
      process.stdout.write('Task complete.\n')
      process.stdout.write('Input tokens: 1234\n')
      process.stdout.write('Output tokens: 567\n')
      process.exit(0)
      break
    }

    case 'blocked': {
      process.stdout.write('Analyzing task...\n')
      await delay(50)
      process.stdout.write('Reading files...\n')
      await delay(50)
      process.stdout.write('I need clarification. Do you want me to proceed? [y/n] ')
      // Wait forever (blocked on input)
      await new Promise(() => {})
      break
    }

    case 'idle': {
      process.stdout.write('Analyzing task...\n')
      await delay(50)
      process.stdout.write('Processing...\n')
      await delay(50)
      // Then go silent forever (no more output, no exit)
      await new Promise(() => {})
      break
    }

    case 'crash': {
      process.stdout.write('Starting task...\n')
      await delay(50)
      process.stderr.write('Error: something went wrong\n')
      process.exit(1)
      break
    }

    default: {
      process.stderr.write(`Unknown mode: ${mode}\n`)
      process.exit(1)
    }
  }
}

main().catch(err => {
  process.stderr.write(`fake-claude error: ${err.message}\n`)
  process.exit(1)
})
