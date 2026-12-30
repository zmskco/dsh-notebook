/**
 * The editor's open tabs, as pure data.
 *
 * A tab is either a file buffer or an AI conversation. Files keep their own
 * buffer, dirty flag and mode, exactly as before; AI tabs carry the retained
 * Session a click on the toolbar's conversation icon created. Both kinds share
 * one ordered list, one active key and one close rule, which is what makes an
 * AI conversation close like any other tab instead of needing a second strip.
 *
 * Everything here is pure and string-in/data-out, so the artifact check drives it
 * directly instead of through a render it cannot reach. The Session reference on
 * a chat tab is an opaque handle for that module: the page creates it and the
 * mounted tab releases it, so this file never imports the DSH client.
 *
 * @module notebook/client/state/tabs
 */
import { initialEditorMode, type EditorMode } from './markdown'

/** One file open in the tab strip. */
export interface OpenFile {
  /** Discriminant for the file half of {@link OpenTab}. */
  kind: 'file'
  /** Project-relative path; the identity of the tab and the key of every write. */
  path: string
  /** The buffer as last read or edited. */
  draft: string
  /** Whether `draft` differs from what was last written. */
  dirty: boolean
  /** Which surface draws it: the rendered page or the markdown behind it. */
  mode: EditorMode
  /**
   * Bumped to re-create the rendered editor for this file.
   *
   * The rendered editor is uncontrolled while mounted — the DOM is the source of
   * truth, so the caret never moves under a re-render — so a fresh parse is asked
   * for with a new key, not by handing it different text.
   */
  docToken: number
  /** True while the first read is still in flight; the tab exists before it lands. */
  loading: boolean
}

/** The part of a retained DSH Session reference the notebook owns. */
export interface ChatSessionReference {
  /** Drop this owner's claim on the Session; idempotent. */
  release(): void
}

/** A Session created for one AI tab, and the reference that keeps it alive. */
export interface ChatSessionHandle {
  /** DSH Session id shown by the embedded conversation. */
  readonly sessionId: string
  /** Retained reference the tab releases when it unmounts. */
  readonly reference: ChatSessionReference
}

/** One AI conversation open in the tab strip. */
export interface ChatTab {
  /** Discriminant for the conversation half of {@link OpenTab}. */
  kind: 'chat'
  /** Stable tab identity, unique among open tabs. */
  id: string
  /** 1-based serial; distinguishes close controls and keeps a closed tab's id unique. */
  ordinal: number
  /** The DSH Session this tab opens, created or restored; known before it attaches for a restore. */
  sessionId?: string
  /** Session title for a restored conversation's tab; absent on a fresh numbered tab. */
  title?: string
  /** The Session once creation lands; absent while the tab is starting. */
  session?: ChatSessionHandle
  /** True while the Host is still creating the Session for this tab. */
  loading: boolean
  /** Why the Session could not be created; the tab stays open and closable. */
  error?: string
}

/** One editor tab: a file buffer or an AI conversation. */
export type OpenTab = OpenFile | ChatTab

/** Whether a tab is an AI conversation. */
export function isChatTab(tab: OpenTab): tab is ChatTab {
  return tab.kind === 'chat'
}

/** Whether a tab is a file buffer. */
export function isFileTab(tab: OpenTab): tab is OpenFile {
  return tab.kind === 'file'
}

/**
 * The key that identifies one file tab.
 * @param path - a project-relative file path.
 * @returns the tab's stable key.
 */
export function fileKey(path: string): string {
  return `file:${path}`
}

/**
 * The key that identifies one AI conversation tab.
 * @param id - the chat tab's id.
 * @returns the tab's stable key.
 */
export function chatKey(id: string): string {
  return `chat:${id}`
}

/**
 * The key that identifies any tab.
 * @param tab - the tab to name.
 * @returns its key, which is also its active value and React key.
 */
export function tabKey(tab: OpenTab): string {
  return isChatTab(tab) ? chatKey(tab.id) : fileKey(tab.path)
}

/**
 * The id of the page a tab controls.
 *
 * One page is shared by every tab — that is what a tab strip over a single editor
 * *is* — so the panel's `aria-labelledby` names the drawn tab and each tab's
 * `aria-controls` names this one id.
 */
export const PAGE_ID = 'dsh-notebook-page'

/**
 * The id of one tab's element.
 *
 * Declared here rather than beside the component so the strip and the page can
 * both use it without importing each other; it is data, and it belongs with the
 * rest of the tab model.
 * @param key - the tab's key ({@link tabKey}).
 * @returns an id safe for a DOM attribute: the key is URI-encoded and its `%`
 *   escapes turned into `_`, so a Chinese chapter folder and a `/` both survive.
 */
export function tabElementId(key: string): string {
  return `dsh-notebook-tab-${encodeURIComponent(key).replaceAll('%', '_')}`
}

/**
 * The name a tab and a tree row show for a path.
 *
 * Both lists name the same file the same way — the last segment — so the tab's
 * type artwork and the row's cannot disagree about which file is meant.
 * @param path - a project-relative POSIX path.
 * @returns its last segment, or the path itself for the workspace root.
 */
export function fileNameOf(path: string): string {
  const name = path.split('/').pop() ?? path
  return name.length > 0 ? name : path
}

/**
 * The open file record for a path.
 * @param tabs - the open tabs.
 * @param path - the path to find.
 * @returns the record, or undefined when that file is not open.
 */
export function findFile(tabs: readonly OpenTab[], path: string): OpenFile | undefined {
  return tabs.find((tab): tab is OpenFile => isFileTab(tab) && tab.path === path)
}

/**
 * The open conversation record for an id.
 * @param tabs - the open tabs.
 * @param id - the chat tab id to find.
 * @returns the record, or undefined when that conversation is not open.
 */
export function findChat(tabs: readonly OpenTab[], id: string): ChatTab | undefined {
  return tabs.find((tab): tab is ChatTab => isChatTab(tab) && tab.id === id)
}

/**
 * The open tab record for any tab key.
 * @param tabs - the open tabs.
 * @param key - a key from {@link tabKey}.
 * @returns the record, or undefined when that tab is not open.
 */
export function findTab(tabs: readonly OpenTab[], key: string | undefined): OpenTab | undefined {
  if (key === undefined) return undefined
  return tabs.find(tab => tabKey(tab) === key)
}

/**
 * Add a tab for a path that is not open yet.
 *
 * A tab appears **before** its file is read, with `loading: true`, so the strip
 * answers a click immediately on a slow disk; `seed` is the shortcut a just-created
 * file takes, because its text is already known and there is nothing to wait for.
 * Opening a path that is already open changes nothing and returns the same array,
 * so the caller's `setState` bails out.
 * @param tabs - the open tabs.
 * @param path - the file to open.
 * @param seed - the text and mode, when they are already known.
 * @returns the new list, or `tabs` when the path was already open.
 */
export function openFile(tabs: OpenTab[], path: string, seed?: { draft: string; mode: EditorMode }): OpenTab[] {
  if (findFile(tabs, path) !== undefined) return tabs
  return [...tabs, {
    kind: 'file',
    path,
    draft: seed?.draft ?? '',
    dirty: false,
    mode: seed?.mode ?? initialEditorMode(path),
    docToken: 0,
    loading: seed === undefined,
  }]
}

/**
 * Change one open file.
 * @param tabs - the open tabs.
 * @param path - which file to change.
 * @param patch - the fields to replace; `kind` and `path` are not among them.
 * @returns the new list, or `tabs` when that path is not open.
 */
export function patchFile(
  tabs: OpenTab[],
  path: string,
  patch: Partial<Omit<OpenFile, 'kind' | 'path'>>,
): OpenTab[] {
  let found = false
  const next = tabs.map((tab) => {
    if (!isFileTab(tab) || tab.path !== path) return tab
    found = true
    return { ...tab, ...patch }
  })
  return found ? next : tabs
}

/**
 * Drop one file tab.
 * @param tabs - the open tabs.
 * @param path - the file to close.
 * @returns the new list, or `tabs` when that path is not open.
 */
export function closeFile(tabs: OpenTab[], path: string): OpenTab[] {
  const index = tabs.findIndex(tab => isFileTab(tab) && tab.path === path)
  if (index < 0) return tabs
  return [...tabs.slice(0, index), ...tabs.slice(index + 1)]
}

/**
 * Drop one tab of either kind by key.
 * @param tabs - the open tabs.
 * @param key - the key of the tab to close.
 * @returns the new list, or `tabs` when that key is not open.
 */
export function closeTab(tabs: OpenTab[], key: string): OpenTab[] {
  const next = tabs.filter(tab => tabKey(tab) !== key)
  return next.length === tabs.length ? tabs : next
}

/**
 * Open a new AI conversation tab.
 *
 * The tab is added immediately with `loading: true`, so the strip and the drawn
 * page answer the click before the Host has even minted the Session. The page
 * attaches the retained Session with {@link attachChatSession} when it lands.
 * A restored conversation passes the existing Session's id and title in `seed`,
 * so its tab already says which conversation it is while the reference is taken.
 * @param tabs - the open tabs.
 * @param sequence - optional monotonic serial for the id, so a tab opened after
 *   every chat closed cannot reuse a React key or a pending release's identity.
 *   The visible ordinal follows the same serial, so a numbered conversation
 *   never appears to come back after it was closed.
 * @param seed - existing Session identity and title when restoring a conversation.
 * @returns the new list and the created tab.
 */
export function openChatTab(
  tabs: OpenTab[],
  sequence?: number,
  seed?: { readonly sessionId?: string, readonly title?: string },
): { tabs: OpenTab[], tab: ChatTab } {
  const ordinal = tabs.reduce((highest, tab) => isChatTab(tab) ? Math.max(highest, tab.ordinal) : highest, 0) + 1
  const serial = sequence !== undefined && Number.isFinite(sequence) && sequence >= 1 ? Math.floor(sequence) : ordinal
  const title = seed?.title?.trim()
  const tab: ChatTab = {
    kind: 'chat',
    id: `ai-${String(serial)}`,
    ordinal: serial,
    loading: true,
    ...(seed?.sessionId === undefined ? {} : { sessionId: seed.sessionId }),
    ...(title === undefined || title.length === 0 ? {} : { title }),
  }
  return { tabs: [...tabs, tab], tab }
}

/**
 * The open conversation tab that already shows a Session, if any.
 *
 * Used before restoring a history row: an already-open conversation is brought
 * forward instead of being mounted in a second tab, because two tabs over one
 * Session would show the same transcript twice and make neither the owner of the
 * next message. A just-created tab records its id at attach time; a restored one
 * records it as soon as the tab opens.
 * @param tabs - the open tabs.
 * @param sessionId - the DSH Session id to look for.
 * @returns the chat tab showing that Session, or undefined.
 */
export function findChatBySession(tabs: readonly OpenTab[], sessionId: string): ChatTab | undefined {
  return tabs.find((tab): tab is ChatTab => isChatTab(tab)
    && (tab.sessionId === sessionId || tab.session?.sessionId === sessionId))
}

/**
 * The open tab that is still a fresh, untitled new conversation, if any.
 *
 * A chat tab is a "new session" until DSH gives its Session a title (after the
 * first message) or until it was restored from history (which seeds a title).
 * The new-chat button reuses this tab instead of opening a second one, mirroring
 * DSH's rule of keeping one blank New Session. A tab whose creation failed has no
 * session to switch to, so it is not reused and the click tries again.
 * @param tabs - the open tabs.
 * @returns the tab a new-chat click should switch to, or undefined.
 */
export function findNewSessionTab(tabs: readonly OpenTab[]): ChatTab | undefined {
  return tabs.find((tab): tab is ChatTab => isChatTab(tab)
    && tab.title === undefined && tab.error === undefined)
}

/**
 * Apply the live Session titles to the open chat tabs.
 *
 * A fresh tab starts untitled and shows the localized New Session label. When DSH
 * finishes its Session (first message / title projection) the Session's live title
 * lands here and the tab renames itself; a restored conversation also follows later
 * renames. Returns `tabs` unchanged when no title moved, so React bails out.
 * @param tabs - the open tabs.
 * @param titles - Session id to displayed title, from {@link chatSessionTitlesOf}.
 * @returns the updated list, or `tabs` when nothing changed.
 */
export function applyChatTitles(
  tabs: OpenTab[],
  titles: Readonly<Record<string, string | undefined>>,
): OpenTab[] {
  let changed = false
  const next = tabs.map((tab) => {
    if (!isChatTab(tab) || tab.sessionId === undefined) return tab
    const title = titles[tab.sessionId]
    if (title === undefined || title.length === 0 || title === tab.title) return tab
    changed = true
    return { ...tab, title }
  })
  return changed ? next : tabs
}

/**
 * Attach the Session a chat tab was waiting for.
 * @param tabs - the open tabs.
 * @param id - the chat tab id.
 * @param session - the retained Session handle.
 * @returns the new list, or `tabs` when that chat tab is gone.
 */
export function attachChatSession(tabs: OpenTab[], id: string, session: ChatSessionHandle): OpenTab[] {
  let found = false
  const next = tabs.map((tab) => {
    if (!isChatTab(tab) || tab.id !== id) return tab
    found = true
    return { ...tab, session, sessionId: session.sessionId, loading: false, error: undefined }
  })
  return found ? next : tabs
}

/**
 * Record a Session-creation failure on a chat tab.
 *
 * The tab stays where the click put it: an error the author can read and close
 * is easier to trust than a tab that silently disappears. It never had a Session,
 * so there is no reference to release.
 * @param tabs - the open tabs.
 * @param id - the chat tab id.
 * @param error - the message to show in the tab body.
 * @returns the new list, or `tabs` when that chat tab is gone.
 */
export function failChatSession(tabs: OpenTab[], id: string, error: string): OpenTab[] {
  let found = false
  const next = tabs.map((tab) => {
    if (!isChatTab(tab) || tab.id !== id) return tab
    found = true
    return { ...tab, loading: false, error }
  })
  return found ? next : tabs
}

/**
 * Move one open file tab to a new path, keeping its buffer.
 *
 * A rename changes the tab's identity — its path is the key of every write — but not
 * its contents, so the record moves rather than being closed and re-opened (which
 * would discard unsaved text and re-read from disk). The `mode` is kept too: a file
 * renamed from `笔记` to `笔记.md` is the same document, and flipping it to the
 * rendered surface because its name gained a suffix would be a surprise.
 * @param tab - the record to move.
 * @param from - its current path.
 * @param to - the path it now has.
 * @returns the record, moved when it was the file at `from`.
 */
export function rekeyFile<T extends OpenTab>(tab: T, from: string, to: string): T | OpenFile {
  return isFileTab(tab) && tab.path === from ? { ...tab, path: to } : tab
}

/**
 * Rewrite one tree entry after a rename, and every entry beneath it.
 *
 * A renamed folder moves its whole subtree, so patching only the folder's own row
 * would leave its children pointing at a path that no longer exists — and the tree
 * would draw them under a folder that is still there but no longer contains them.
 * @param entry - one listing entry, of any shape that carries `path` and `name`.
 * @param from - the old project-relative path.
 * @param to - the new one.
 * @param name - the new basename, for the entry itself.
 * @returns the entry, rewritten when it is inside `from`.
 */
export function renameEntry<T extends { path: string, name: string }>(
  entry: T,
  from: string,
  to: string,
  name: string,
): T {
  if (entry.path === from) return { ...entry, path: to, name }
  if (!entry.path.startsWith(`${from}/`)) return entry
  return { ...entry, path: `${to}${entry.path.slice(from.length)}` }
}

/**
 * Which tabs a "close all" gesture closes, and which one stays drawn.
 *
 * The gesture closes the whole strip once, after every dirty file has been
 * written. A write that was refused keeps its file tab open — closing it would
 * leave the author's sentence nowhere but the error banner — while AI tabs, which
 * have no buffer to lose, always close. The plan can therefore be "everything but
 * the file that could not be written".
 *
 * The page after it follows the same reading as a single close: a drawn tab that
 * closes hands the editor to a tab that stayed; a drawn tab that stays (because its
 * write was refused, or it was opened while the writes were in flight) keeps the
 * page. With nothing kept, the editor is empty.
 * @param tabs - the open tabs, **before** the close, in tab order.
 * @param refused - the file paths whose write was refused; those file tabs stay.
 * @param active - the key of the tab that is drawn now.
 * @returns the keys to close, and the key to draw afterwards.
 */
export function planCloseAll(
  tabs: readonly OpenTab[],
  refused: ReadonlySet<string>,
  active: string | undefined,
): { close: string[], active: string | undefined } {
  const closable = (tab: OpenTab): boolean => !isFileTab(tab) || !refused.has(tab.path)
  const close = tabs.filter(closable).map(tab => tabKey(tab))
  // `active` may name a tab opened after the gesture started: that one is not in
  // `close`, so the page simply keeps it.
  if (active !== undefined && !close.includes(active)) return { close, active }
  const kept = tabs.filter(tab => !closable(tab)).map(tab => tabKey(tab))
  return { close, active: kept[0] }
}

/**
 * Which tab should be drawn after one closes.
 *
 * Closing a tab the author is not looking at leaves the selection alone. Closing
 * the drawn one moves to the neighbour on its right — the tab that took its place —
 * or, when the last tab closed, to the new last one. Only closing the only tab
 * leaves the editor empty.
 * @param tabs - the open tabs, **before** the close.
 * @param closedKey - the key of the tab being closed.
 * @param active - the key of the tab that is drawn now.
 * @returns the key to draw next, or undefined when nothing is left.
 */
export function nextActive(tabs: readonly OpenTab[], closedKey: string, active: string | undefined): string | undefined {
  if (active !== closedKey) return active
  const index = tabs.findIndex(tab => tabKey(tab) === closedKey)
  if (index < 0) return active
  const remaining = [...tabs.slice(0, index), ...tabs.slice(index + 1)]
  if (remaining.length === 0) return undefined
  const next = remaining[Math.min(index, remaining.length - 1)]
  return next === undefined ? undefined : tabKey(next)
}
