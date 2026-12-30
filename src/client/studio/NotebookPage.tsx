/**
 * The studio page: two columns, and nothing above them.
 *
 * Left is the directory column — the story switcher over the project's file
 * tree — and right is the editor. The harness Conversation used to be a third
 * column on the right; it now lives in the editor's tab strip as a closeable AI
 * tab, opened from the conversation icon at the top of the editor. The page is
 * therefore just those two regions and one drag boundary.
 *
 * This component owns the project snapshot, the retained Session references the
 * AI tabs run on, and the one always-mounted conversation instance that binds
 * the main Session for the page's HTTP calls. The directory column and the editor
 * read the snapshot; that keeps one refresh path: a save anywhere calls
 * `reload`, and the columns re-derive from the new snapshot.
 */
import * as React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, messageOf, WORKSPACE_PROJECT } from '../api'
import { CHAT_SLOT } from './ConversationPane'
import type { PaneLayout } from '../state/layout'
import { loadLayout, resizePane, saveLayout } from '../state/layout'
import { NotebookTab } from './NotebookTab'
import { fallbackT, type StringKey, type T } from '../strings'
import { loadPrefs, savePrefs } from '../state/editor-prefs'
import type { EditorPrefs } from '../state/editor-prefs'
import type { ChatSessionHandle, ChatTab } from '../state/tabs'
import { chatHistoryOf, chatSessionTitlesOf } from '../state/chat-history'
import type { SessionListLike } from '../state/chat-history'
import type { NotebookState } from '../../host/types'
import type { WorkspaceSelectedHandler } from '../dsh'
import { ErrorNote, StyleSheet } from '../ui'

/** The parts of one Workspace record this page reads to find its own workspace. */
export interface WorkspaceItemLike {
  readonly workspaceId: string
  readonly path: string
}

/** The parts of the Workspace snapshot this page reads. */
export interface WorkspaceSnapshotLike {
  readonly items: readonly WorkspaceItemLike[]
}

/** Creates and retains one fresh Session for a new AI tab. */
export type CreateChatSession = (target: { workspaceId?: string, cwd?: string }) => Promise<ChatSessionHandle>

/** The framework seat that pins a scope to an explicit Session reference. */
export type SessionProviderComponent = React.ComponentType<{
  session?: unknown
  children?: React.ReactNode
}>

export interface NotebookPageProps {
  /** The framework's locale seat, present because the entry declares `locale:`. */
  t?: (key: string) => string
  /**
   * Renders the child slot this entry declared.
   *
   * Injected by the slot renderer because `children` names {@link CHAT_SLOT}; it
   * is the seat that makes the panel a *host* for the harness Conversation rather
   * than a copy of it. Optional so a shell that changed shape degrades to a page
   * without conversation tabs instead of failing to render.
   */
  renderSlot?: (key: string, owner?: Record<string, unknown>) => React.ReactNode
  /**
   * Opens a Workspace picked in the embedded Conversation's Hero. Handed down
   * from the `main` registration's injected face.
   */
  onWorkspaceSelected?: WorkspaceSelectedHandler
  /**
   * Mints a fresh Session and returns its retained reference, for one AI tab.
   *
   * Injected by the `main` registration from the shell's `sessions` service. The
   * page uses the current workspace from `useWorkspaces` when it can find one, and
   * falls back to the directory root the Host reported.
   */
  createChatSession?: CreateChatSession
  /**
   * The shell's Workspace list selector; only its `items` are needed to map the
   * notebook's directory root back to a Workspace id, so new Sessions are attached
   * to the same workspace as the notebook.
   */
  useWorkspaces?: <S>(selector: (value: WorkspaceSnapshotLike) => S) => S
  /**
   * The shell's Session list selector, for the history menu. Read for its rows and
   * titles only; the menu is a view over DSH's own Session index, not a second one.
   */
  useSessions?: <S>(selector: (value: SessionListLike) => S) => S
  /**
   * Retain an existing Session for an AI tab restored from the history menu.
   * Injected by the `main` registration; absent when the shell has no sessions.
   */
  restoreChatSession?: (sessionId: string) => Promise<ChatSessionHandle>
  /**
   * Pins a subtree to an explicit retained Session. The renderer injects this
   * because this registration declares a session-scoped child ({@link CHAT_SLOT});
   * each AI tab wraps its conversation in it.
   */
  SessionProvider?: SessionProviderComponent
}

/** Stable empty Workspace list for a shell that did not provide the selector. */
const NO_WORKSPACES: readonly WorkspaceItemLike[] = []

/**
 * One AI tab's retained Session, released when the tab unmounts.
 *
 * The effect owns the release rather than the close handler: removing a tab from
 * state first lets React tear down this subtree, and only then does the reference
 * drop. Releasing before the unmount would leave the still-rendering
 * `SessionProvider` pointing at an inactive generation.
 */
function ChatTabHost(props: {
  session: ChatSessionHandle
  provider: SessionProviderComponent | undefined
  hidden: boolean
  children?: React.ReactNode
}): React.ReactElement {
  const { session, provider, hidden, children } = props
  // The release waits one macrotask and is cancelled by a StrictMode effect
  // replay's immediate setup: releasing during that replay would drop a reference
  // the still-mounted conversation needs. A real unmount leaves `live` false and
  // releases the Session.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    const reference = session.reference
    return () => {
      live.current = false
      setTimeout(() => { if (!live.current) reference.release() }, 0)
    }
  }, [session])
  const content = provider === undefined
    ? children
    : React.createElement(provider, { session: session.reference }, children)
  return React.createElement('div', {
    className: 'dsh-notebook-chatTab',
    hidden,
  }, content)
}

export function NotebookPage(props: NotebookPageProps): React.ReactElement {
  const seat = props.t
  const renderSlot = props.renderSlot
  const onWorkspaceSelected = props.onWorkspaceSelected
  const SessionProvider = props.SessionProvider
  const createSession = props.createChatSession
  const t: T = useCallback((key: StringKey) => {
    if (seat !== undefined) {
      try {
        const value = seat(key)
        if (typeof value === 'string' && value.length > 0 && value !== key) return value
      } catch {
        // A locale seat that throws must not blank the page.
      }
    }
    return fallbackT(key)
  }, [seat])

  const [state, setState] = useState<NotebookState | undefined>(undefined)
  const [error, setError] = useState<string | undefined>(undefined)
  /** The directory column width. See `layout.ts` for the drag rules. */
  const [layout, setLayout] = useState<PaneLayout>(loadLayout)
  /**
   * The paper, typeface and text size.
   *
   * Owned by the page rather than by the editor column: the paper is the look of
   * the whole panel — directory column and editor, including AI tabs — so the
   * element that carries `data-paper` is the page's root.
   */
  const [prefs, setPrefs] = useState<EditorPrefs>(loadPrefs)

  // The shell's selector is a hook, so it has to be called unconditionally on
  // every render when it exists. Selecting the stable items array (not a fresh
  // mapped array) keeps the external-store snapshot reference stable.
  const workspaces = props.useWorkspaces?.(snapshot => snapshot.items) ?? NO_WORKSPACES
  // The same rule for the Session list: select the snapshot itself, then derive
  // the history rows in a memo so an unrelated re-render does not rebuild them.
  const sessions = props.useSessions?.(snapshot => snapshot)
  const restoreSession = props.restoreChatSession
  const chatHistory = useMemo(
    () => sessions === undefined || state?.rootDir === undefined
      ? []
      : chatHistoryOf(sessions, state.rootDir, 50, t('untitledSession')),
    [sessions, state?.rootDir, t],
  )
  // Live titles for open AI tabs: a blank Session keeps the New Session label, and
  // once it has messages DSH's title (or the untitled label) replaces it, so a used
  // conversation stops being a "new session" tab.
  const chatTitles = useMemo(
    () => sessions === undefined ? {} : chatSessionTitlesOf(sessions, t('untitledSession')),
    [sessions, t],
  )

  /** Remember one typography change, and write it through. */
  const updatePrefs = useCallback((patch: Partial<EditorPrefs>): void => {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      savePrefs(next)
      return next
    })
  }, [])

  // Persisted once the gesture settles, not on every move: this write is
  // synchronous and a pointermove fires dozens of times a second, which would put
  // storage I/O in the middle of the drag. A pending write is simply replaced,
  // and the 400ms window is short enough that closing the tab inside it is not a
  // realistic way to lose a width.
  useEffect(() => {
    const timer = setTimeout(() => { saveLayout(layout) }, 400)
    return () => { clearTimeout(timer) }
  }, [layout])

  /**
   * Apply a drag.
   *
   * The functional update is what keeps a fast drag honest: the handler holds the
   * width the drag started from, and only the current layout knows what the rest
   * of the row needs.
   */
  const resizeSide = useCallback((next: number, total: number): void => {
    setLayout(current => resizePane(current, next, total))
  }, [])

  const loadState = useCallback(async (): Promise<NotebookState | undefined> => {
    setError(undefined)
    try {
      const next = await api.state()
      setState(next)
      return next
    } catch (cause: unknown) {
      setError(messageOf(cause))
      return undefined
    }
  }, [])

  useEffect(() => { void loadState() }, [loadState])

  /**
   * Put the Session's working directory on the workspace the tree shows.
   *
   * The panel no longer opens one story out of a library, so there is no
   * selection to follow: the directory the model works in is the workspace this
   * page is rooted at. Fired once, because it cannot change while the page lives.
   *
   * With a chat seat the binder instance does it instead: it is the half that
   * knows which Session the page serves, so it also follows a Session change. This
   * effect remains for the shell that gave the page no chat seat to host, and it is
   * guarded on exactly that so the two never both fire.
   */
  useEffect(() => {
    if (renderSlot !== undefined) return
    void api.focus(WORKSPACE_PROJECT).catch(() => undefined)
  }, [renderSlot])

  /**
   * Create one fresh Session for an AI tab, in the workspace the tree shows.
   *
   * A Workspace id attaches the new Session to the same sidebar group as the
   * notebook; if the list is not available or has no matching path, the Host still
   * accepts the directory root, which keeps the chat pointed at the same files.
   * The root is read from the loaded state rather than guessed, so the click is
   * answered with an explanation if the workspace is still loading.
   */
  const onCreateChat = useCallback(async (): Promise<ChatSessionHandle> => {
    if (createSession === undefined) throw new Error(t('chatNoHost'))
    const rootDir = state?.rootDir
    if (rootDir === undefined) throw new Error(t('chatNoWorkspace'))
    const wanted = rootDir.toLowerCase()
    const workspace = workspaces.find(item => item.path === rootDir || item.path.toLowerCase() === wanted)
    if (workspace !== undefined) return createSession({ workspaceId: workspace.workspaceId })
    return createSession({ cwd: rootDir })
  }, [createSession, state?.rootDir, t, workspaces])

  /** Whether this shell can host a new conversation tab. */
  const canChat = renderSlot !== undefined && createSession !== undefined && SessionProvider !== undefined
  /** Whether earlier Sessions can be restored into a conversation tab. */
  const canRestoreChat = canChat && restoreSession !== undefined

  /**
   * Draw one AI tab's body.
   *
   * The conversation is the real harness content, run under the tab's retained
   * Session reference. Keeping every chat tab rendered and hiding the inactive
   * ones with `hidden` preserves scroll position and composer drafts across tab
   * switches; the SessionProvider is still per tab, so no two tabs share a
   * Session. The conversation element is created before the provider mounts but
   * rendered inside it, which is how the framework resolves its session-maybe
   * scope to the explicit reference.
   */
  const renderChat = useCallback((tab: ChatTab, active: boolean): React.ReactNode => {
    if (tab.session === undefined) {
      return React.createElement('div', {
        key: `chat-loading:${tab.id}`,
        className: 'dsh-notebook-chatTab',
        hidden: !active,
      }, tab.error === undefined
        ? React.createElement('div', { className: 'dsh-notebook-empty', role: 'status' }, t('startingChat'))
        : React.createElement('div', { className: 'dsh-notebook-empty' }, React.createElement(ErrorNote, null, tab.error)))
    }
    const conversation = renderSlot === undefined
      ? React.createElement('div', { className: 'dsh-notebook-empty' }, t('chatNoHost'))
      : renderSlot(CHAT_SLOT, { projectId: WORKSPACE_PROJECT, onWorkspaceSelected })
    return React.createElement(ChatTabHost, {
      key: `chat:${tab.id}`,
      session: tab.session,
      provider: SessionProvider,
      hidden: !active,
    }, conversation)
  }, [SessionProvider, onWorkspaceSelected, renderSlot, t])

  // The one instance that keeps the page's HTTP layer bound to the main Session.
  // It renders nothing; `ConversationPane` does the binding during render and the
  // focus in its effect. It stays mounted when every AI tab is closed, because
  // those tabs are conversations, not the page's Session owner.
  const binder = renderSlot === undefined
    ? null
    : React.createElement('div', { className: 'dsh-notebook-binder', 'aria-hidden': true },
      renderSlot(CHAT_SLOT, {
        projectId: WORKSPACE_PROJECT,
        onWorkspaceSelected,
        bindingOnly: true,
      }))

  const bodyStyle: React.CSSProperties & Record<string, string> = {
    '--ns-side': `${String(layout.side)}px`,
  }

  const sandbox = state?.sandbox
  // Warn before the first save rather than after it. The guidance arrives from
  // the Host already spelled out with absolute paths and a paste-ready patch
  // block, so the page only has to place it. There is exactly one arrangement
  // left to warn about — a read-only deployment, where the panel and the model's
  // own tools are refused by the same boundary — because the tree is rooted at
  // the workspace itself and nothing can put it outside.
  const sandboxWarning = sandbox !== undefined && sandbox.guidance !== null
    ? React.createElement('div', { className: 'dsh-notebook-warn' },
      React.createElement('div', { className: 'dsh-notebook-warnTitle' }, t('unwritableTitle')),
      React.createElement('pre', { className: 'dsh-notebook-warnBody' }, sandbox.guidance),
    )
    : null

  // The stylesheet is rendered, not fetched, so it lives exactly as long as the
  // panel and disappears with it. It has to be here — the outermost element the
  // page always renders — rather than inside a branch, or the loading and
  // empty-project states would flash unstyled.
  return React.createElement('div', {
    className: 'dsh-notebook-root',
    // The paper covers the whole panel: the directory column and the editor,
    // including every AI tab, sit on it (the stylesheet remaps the theme tokens
    // under this attribute, so nothing inside keeps the shell's own surface colour).
    'data-paper': prefs.paper,
  },
    React.createElement(StyleSheet),
    sandboxWarning === null
      ? null
      : React.createElement('div', { style: { padding: '10px 16px 0', flex: 'none' } }, sandboxWarning),
    error === undefined ? null : React.createElement('div', { style: { padding: '10px 16px 0', flex: 'none' } }, React.createElement(ErrorNote, null, error)),
    // One flex row holds the two regions: the directory column and the editor
    // (with the drag handle between them). The binder is display:none: it exists
    // only to hold the Session the page's requests belong to.
    React.createElement('div', {
      className: 'dsh-notebook-body',
      style: bodyStyle,
    },
      React.createElement(NotebookTab, {
        t,
        side: layout.side,
        onSideResize: resizeSide,
        canChat,
        onCreateChat,
        canRestoreChat,
        onRestoreChat: restoreSession,
        chatHistory,
        chatTitles,
        renderChat,
        prefs,
        onPrefsChange: updatePrefs,
      }),
      binder,
    ),
  )
}
