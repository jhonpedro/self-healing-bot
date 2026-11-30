import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export function outOfScope(paths, allowedPrefix = 'bot/') {
  return paths.filter((p) => !path.posix.normalize(p).startsWith(allowedPrefix))
}

function changedPaths() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean)
  return [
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
