export interface Env {
  SHOP: KVNamespace
  /** "owner/name" */
  GITHUB_REPO: string
  /** "true" to let sabotage trigger the repair workflow. */
  GITHUB_DISPATCH_ENABLED: string
  /** Fine-grained token for this repo: Actions read/write (dispatch, runs) and Issues read (activity feed). */
  GITHUB_TOKEN?: string
}

export interface ActivityItem {
  kind: 'run' | 'pr' | 'issue'
  title: string
  status: string
  url: string
  at: string
}

const API = 'https://api.github.com'

function headers(env: Env): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'self-healing-bot',
    ...(env.GITHUB_TOKEN ? { Authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}),
  }
}

/** Starts the repair workflow. Returns whether GitHub accepted it. Never throws. */
export async function triggerRepair(env: Env, reason: string): Promise<boolean> {
  if (env.GITHUB_DISPATCH_ENABLED !== 'true' || !env.GITHUB_TOKEN) return false
  try {
    const res = await fetch(`${API}/repos/${env.GITHUB_REPO}/actions/workflows/repair.yml/dispatches`, {
      method: 'POST',
      headers: { ...headers(env), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'main', inputs: { reason } }),
    })
    return res.status === 204
  } catch {
    return false
  }
}

interface RunJson { display_title: string; status: string; conclusion: string | null; html_url: string; created_at: string }
interface IssueJson { title: string; state: string; html_url: string; created_at: string; pull_request?: unknown; user?: { login: string } }

/** Only the workflow's own PRs and issues are shown: anyone can open an issue on a public repo. */
const WORKFLOW_AUTHOR = 'github-actions[bot]'

async function getJson<T>(env: Env, path: string): Promise<T> {
  const res = await fetch(`${API}/repos/${env.GITHUB_REPO}${path}`, { headers: headers(env) })
  if (!res.ok) throw new Error(`GitHub ${res.status}`)
  return res.json() as Promise<T>
}

/** Latest repair runs, PRs and issues, newest first. Empty on any error. */
export async function fetchActivity(env: Env): Promise<ActivityItem[]> {
  try {
    const [runs, issues] = await Promise.all([
      getJson<{ workflow_runs: RunJson[] }>(env, '/actions/workflows/repair.yml/runs?per_page=5'),
      getJson<IssueJson[]>(env, '/issues?state=all&per_page=30'),
    ])
    const own = issues.filter((i) => i.user?.login === WORKFLOW_AUTHOR).slice(0, 5)
    const items: ActivityItem[] = [
      ...runs.workflow_runs.map((r): ActivityItem => ({
        kind: 'run', title: r.display_title, status: r.conclusion ?? r.status, url: r.html_url, at: r.created_at,
      })),
      ...own.map((i): ActivityItem => ({
        kind: i.pull_request ? 'pr' : 'issue', title: i.title, status: i.state, url: i.html_url, at: i.created_at,
      })),
    ]
    return items.sort((a, b) => b.at.localeCompare(a.at))
  } catch {
    return []
  }
}
