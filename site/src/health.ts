export interface FeedItem {
  kind: string
  title: string
  status: string
  url: string
  at: string
}

export interface Health {
  level: 'ok' | 'busy' | 'bad' | 'unknown'
  label: string
  detail: string
  url?: string
}

export function botHealth(items: FeedItem[], changedAt: number | null, dispatched: boolean | null): Health {
  const latest = items
    .filter((i) => i.kind === 'run')
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (changedAt !== null && (!latest || Date.parse(latest.at) < changedAt - 5000)) {
    if (dispatched === false) {
      return { level: 'unknown', label: 'Next check within 30 minutes', detail: 'Instant repairs are off right now, so the scheduled check will catch this change.' }
    }
    return { level: 'busy', label: 'Starting a repair run…', detail: 'The shop changed. GitHub is spinning up a machine to test the bot.' }
  }
  if (!latest) return { level: 'unknown', label: 'No runs yet', detail: 'Break the shop to start one.' }
  if (['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(latest.status)) {
    return { level: 'busy', label: 'Checking and repairing…', detail: 'The bot is running against the shop. If it fails, the AI agent steps in.', url: latest.url }
  }
  if (latest.status === 'success') {
    return { level: 'ok', label: 'Bot is working', detail: 'The last run went through all four steps.', url: latest.url }
  }
  if (latest.status === 'failure') {
    return { level: 'bad', label: 'Bot is broken', detail: 'The agent could not fix it from the page. Reset the shop to bring it back.', url: latest.url }
  }
  return { level: 'unknown', label: 'Last run: ' + latest.status, detail: '', url: latest.url }
}

export function sinceOpened(items: FeedItem[], openedAt: number): FeedItem[] {
  return items.filter((i) => Date.parse(i.at) >= openedAt)
}
