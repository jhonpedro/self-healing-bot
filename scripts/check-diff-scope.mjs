// Fails the repair run if the agent touched anything outside bot/.
// Usage: node scripts/check-diff-scope.mjs
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Returns the paths that are not inside `allowedPrefix`. */
export function outOfScope(paths, allowedPrefix = 'bot/') {
  return paths.filter((p) => !path.posix.normalize(p).startsWith(allowedPrefix))
}

function changedPaths() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean)
  return [
    // Deletions don't count: the workflow itself hides site/ and docs/ from the agent.
    ...git('diff', '--name-only', '--no-renames', '--diff-filter=d', '-z', 'HEAD'),
    ...git('ls-files', '--others', '--exclude-standard', '-z'),
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const offenders = outOfScope(changedPaths())
  if (offenders.length) {
    console.error('The agent changed files outside bot/:')
    for (const p of offenders) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log('Diff scope OK: only bot/ changed.')
}
