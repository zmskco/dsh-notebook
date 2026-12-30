/**
 * The history menu's data: which existing Sessions can be restored into an AI tab.
 *
 * The notebook does not keep its own session index: DSH's client `sessions` list is
 * the single source of truth (title, workspace path, last activity, running state).
 * This module only chooses the rows worth offering — the current workspace's ordinary,
 * non-blank conversations, newest first — and formats their relative time. Pure, so
 * the artifact check drives the rules as data instead of through a render.
 *
 * @module notebook/client/state/chat-history
 */
import type { T } from '../strings'

/** The parts of one DSH Session summary the history menu reads. */
export interface SessionSummaryLike {
  readonly sessionId?: string
  readonly id?: string
  readonly title?: string
  readonly displayTitle?: string
  readonly cwd?: string
  readonly parentId?: string
  readonly origin?: string
  readonly blank?: boolean
  readonly running?: boolean
  readonly updatedAt?: number
  readonly formatStatus?: string
}

/** The parts of the client Session list this module needs. */
export interface SessionListLike {
  readonly ids: readonly string[]
  readonly byId: Readonly<Record<string, SessionSummaryLike | undefined>>
}

/** One row of the history menu. */
export interface ChatHistoryItem {
  /** DSH Session id; restarting this session is what the row does. */
  readonly sessionId: string
  /** Human-facing label: durable title, project basename, then Session id. */
  readonly title: string
  /** Last activity in epoch milliseconds; 0 when the Host did not say. */
  readonly updatedAt: number
  /** Whether the Session currently has a running turn. */
  readonly running: boolean
}

/**
 * Whether two workspace paths name the same directory.
 *
 * The notebook root comes from the Host and the Session's `cwd` from the Session
 * list; on Windows they can differ in slashes and case, so both are normalised
 * before the comparison. A trailing slash is ignored on every platform.
 * @param left - one absolute path.
 * @param right - the other absolute path.
 * @returns true when both name the same directory.
 */
export function sameWorkspacePath(left: string, right: string): boolean {
  const normalize = (value: string): string => {
    let text = value.split('\\').join('/')
    while (text.length > 1 && text.endsWith('/')) text = text.slice(0, -1)
    return text.toLowerCase()
  }
  return normalize(left) === normalize(right)
}

/**
 * Choose the Sessions the history menu offers, newest activity first.
 *
 * Mirrors what DSH's own sidebar keeps visible: ordinary conversations only.
 * Blank Sessions have nothing to restore, subagent children belong to their
 * parent's transcript, side conversations open from their source Session, and a
 * Session that needs log migration cannot be opened here. Sessions whose `cwd` is
 * outside the notebook's workspace are left out: this is a workspace notebook, so
 * its history menu names the conversations of the workspace on screen.
 * @param list - the client Session list snapshot.
 * @param rootDir - the notebook workspace root.
 * @param limit - most rows to return; defaults to 50.
 * @param untitledLabel - label for a non-blank Session without a title yet.
 * @returns the history rows, most recently active first.
 */
export function chatHistoryOf(list: SessionListLike, rootDir: string, limit = 50, untitledLabel = '未命名'): ChatHistoryItem[] {
  const items: ChatHistoryItem[] = []
  const seen = new Set<string>()
  for (const id of list.ids) {
    const summary = list.byId[id]
    if (summary === undefined) continue
    if (summary.blank === true) continue
    if (summary.origin === 'subagent' || summary.origin === 'side') continue
    if (summary.formatStatus === 'migration-required') continue
    if (summary.cwd === undefined || !sameWorkspacePath(summary.cwd, rootDir)) continue
    const sessionId = summary.sessionId ?? summary.id ?? id
    if (sessionId.length === 0 || seen.has(sessionId)) continue
    seen.add(sessionId)
    const title = summary.title?.trim() ?? ''
    items.push({
      sessionId,
      title: title.length > 0 ? title : untitledLabel,
      updatedAt: typeof summary.updatedAt === 'number' && Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0,
      running: summary.running === true,
    })
  }
  items.sort((left, right) => right.updatedAt - left.updatedAt)
  return limit > 0 ? items.slice(0, limit) : items
}

/**
 * The live title of every non-blank, ordinary Session, by Session id.
 *
 * Mirrors DSH's sidebar: a blank Session shows the localized "new session" label
 * and is left out here; a non-blank Session with no durable title yet shows the
 * untitled fallback; once DSH projects a title it appears here and the tab follows.
 * @param list - the client Session list snapshot.
 * @param untitledLabel - label for a non-blank Session without a title yet.
 * @returns a lookup table from Session id to its displayed title.
 */
export function chatSessionTitlesOf(list: SessionListLike, untitledLabel = '未命名'): Record<string, string> {
  const titles: Record<string, string> = {}
  for (const id of list.ids) {
    const summary = list.byId[id]
    if (summary === undefined) continue
    if (summary.blank === true) continue
    if (summary.origin === 'subagent' || summary.origin === 'side') continue
    const sessionId = summary.sessionId ?? summary.id ?? id
    if (sessionId.length === 0) continue
    const title = summary.title?.trim() ?? ''
    titles[sessionId] = title.length > 0 ? title : untitledLabel
  }
  return titles
}

/**
 * Say how long ago a Session was active, in the panel's own words.
 *
 * Under a minute is "just now"; then minutes, hours and days; older dates fall
 * back to the local date so a months-old entry stays readable.
 * @param updatedAt - last activity in epoch milliseconds.
 * @param now - the current time in epoch milliseconds.
 * @param t - the panel translator.
 * @returns the relative time label.
 */
export function chatRelativeTime(updatedAt: number, now: number, t: T): string {
  const elapsed = Number.isFinite(updatedAt) && Number.isFinite(now) ? Math.max(0, now - updatedAt) : 0
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 1) return t('timeJustNow')
  if (minutes < 60) return t('timeMinutesAgo').replace('{count}', String(minutes))
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('timeHoursAgo').replace('{count}', String(hours))
  const days = Math.floor(hours / 24)
  if (days < 30) return t('timeDaysAgo').replace('{count}', String(days))
  try {
    return new Date(updatedAt).toLocaleDateString()
  } catch {
    return t('timeDaysAgo').replace('{count}', String(days))
  }
}
