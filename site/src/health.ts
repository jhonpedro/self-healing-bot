export interface FeedItem {
  kind: string
  title: string
  status: string
  url: string
  at: string
}

export interface Check {
  id: string
  kind: 'check' | 'repair'
  reason: string
  at: string
  ok: boolean
  error: string | null
  detail: string | null
  runUrl: string
  shot: string | null
}

export interface Health {
  level: 'ok' | 'busy' | 'bad' | 'unknown'
  label: string
  detail: string
  url?: string
}

export function botHealth(items: FeedItem[], checks: Check[], changedAt: number | null, dispatched: boolean | null): Health {
  const run = items
    .filter((i) => i.kind === 'run')
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  const check = [...checks].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (changedAt !== null && (!run || Date.parse(run.at) < changedAt - 5000)) {
    if (dispatched === false) {
      return { level: 'unknown', label: 'Next check within 30 minutes', detail: 'Instant checks are off right now, so the scheduled check will catch this change.' }
    }
    return { level: 'busy', label: 'Starting a health check…', detail: 'The shop changed. GitHub is spinning up a machine to test the bot.' }
  }
  if (run && ['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(run.status)) {
    if (run.title.startsWith('repair')) {
      return { level: 'busy', label: 'The agent is repairing the bot…', detail: 'Claude Code is reading the page and rewriting the bot.', url: run.url }
    }
    return { level: 'busy', label: 'Health check running…', detail: 'The bot is going through the four steps.', url: run.url }
  }
  if (check) {
    if (check.ok) {
      const detail = check.kind === 'repair' ? 'The agent fixed it. The check after the repair passed.' : 'The last check went through all four steps.'
      return { level: 'ok', label: 'Bot is working', detail, url: check.runUrl }
    }
    const detail = (check.error ?? 'The last check failed.') + (check.kind === 'repair' ? ' The agent could not fix it. Reset the shop to bring it back.' : '')
    return { level: 'bad', label: 'Bot is broken', detail, url: check.runUrl }
  }
  if (run && run.status === 'success') return { level: 'ok', label: 'Bot is working', detail: 'The last run passed.', url: run.url }
  if (run && run.status === 'failure') return { level: 'bad', label: 'Bot is broken', detail: 'The last run failed.', url: run.url }
  return { level: 'unknown', label: 'No checks yet', detail: 'Break the shop to start one.' }
}

export function sinceOpened<T extends { at: string }>(items: T[], openedAt: number): T[] {
  return items.filter((i) => Date.parse(i.at) >= openedAt)
}
