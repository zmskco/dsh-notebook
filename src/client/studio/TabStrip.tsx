/**
 * The editor's tab strip.
 *
 * One tab per open file or AI conversation, directly under the typography row:
 * the row is the panel's own controls, the tabs are the documents (and chats),
 * and a tab's name is what the strip is for. File tabs carry the same type
 * artwork the directory tree drew for that file ({@link TreeIcon}); AI tabs carry
 * the conversation glyph from the toolbar. Both close through the same control.
 *
 * Kept apart from `NotebookTab` because it owns nothing: it renders a list and
 * reports the two gestures a strip has, and the page decides what they mean (a
 * choose activates a tab, a close may write a file first or release a Session).
 *
 * Two details are less obvious than the drawing:
 *
 * - **A repeated file name says which one it is.** Chapters live in folders, so
 *   `第一章/笔记.md` and `第二章/笔记.md` are both `笔记.md`; a strip that showed only
 *   the last segment would offer two identical-looking tabs. When two open files
 *   share a name, each of them names its folder too. Fresh AI tabs use DSH's own
 *   "新会话" title; a restored conversation names its Session title instead.
 * - **The keyboard runs the strip.** One Tab stop (the drawn tab), arrows to move,
 *   `Delete` to close — which is what lets the close control be out of the tab
 *   order for every tab but the drawn one without hiding the action.
 */
import * as React from 'react'
import { useEffect, useRef } from 'react'
import { ChatIcon } from '../glyphs'
import { TreeIcon } from '../icons/material'
import {
  fileNameOf,
  isChatTab,
  isFileTab,
  nextActive,
  PAGE_ID,
  tabElementId,
  tabKey,
} from '../state/tabs'
import type { ChatTab, OpenFile, OpenTab } from '../state/tabs'
import type { T } from '../strings'

export interface TabStripProps {
  /** The open tabs, in the order they are drawn. */
  tabs: readonly OpenTab[]
  /** The key of the drawn tab; the only one with a full-opacity face. */
  active: string | undefined
  /** The panel's translator. */
  t: T
  /** A tab was clicked, or reached with the arrow keys. */
  onChoose: (key: string) => void
  /** The close control was used, or `Delete` was pressed on a focused tab. */
  onClose: (key: string) => void
  /**
   * The count and save state of the drawn file.
   *
   * They sit at the right end of this row rather than in the wrapping toolbar
   * above: the toolbar re-flows as the column narrows, and a number that gains a
   * digit while the author types must not push the page down. This row never wraps.
   */
  meta?: React.ReactNode
}

/** A tab is 30px tall, so its artwork is drawn a size down from the tree's. */
const TAB_ICON_SIZE = 14

/**
 * A file tab's displayed name.
 *
 * The last segment, unless another open file has the same one — then the folder it
 * sits in is appended, because two identical labels would make the strip useless
 * for exactly the workspace this plugin is built for (a folder per chapter).
 * @param tabs - every open tab, so the collision can be seen among files.
 * @param file - the file tab being named.
 * @returns the label, and the full path for its tooltip.
 */
export function tabLabel(tabs: readonly OpenTab[], file: OpenFile): string {
  const name = fileNameOf(file.path)
  const repeated = tabs.some(other => isFileTab(other) && other.path !== file.path && fileNameOf(other.path) === name)
  if (!repeated) return name
  const parent = file.path.split('/').slice(-2, -1)[0]
  return parent === undefined ? name : `${name} · ${parent}`
}

/**
 * The name a tab shows, for both kinds.
 * @param tabs - every open tab, for file-name collisions.
 * @param tab - the tab being named.
 * @param t - the panel translator.
 * @returns the file label, or the restored Session's title for a conversation;
 *   a fresh conversation is `新会话`, the same title DSH gives a new Session.
 */
export function tabDisplayName(tabs: readonly OpenTab[], tab: OpenTab, t: T): string {
  if (isChatTab(tab)) return tab.title !== undefined && tab.title.length > 0
    ? tab.title
    : t('newSession')
  return tabLabel(tabs, tab)
}

/**
 * The strip under the toolbar.
 * @param props - see {@link TabStripProps}.
 * @returns the tab list, or `null` with every tab closed.
 */
export function TabStrip({ tabs, active, t, onChoose, onClose, meta }: TabStripProps): React.ReactElement | null {
  /**
   * The rendered tab elements, by key.
   *
   * The strip is one control for the keyboard: the arrows move the selection, so
   * focus has to move with it. A map of nodes is what lets that happen without
   * each tab knowing about its neighbours.
   */
  const nodes = useRef(new Map<string, HTMLElement>())
  /**
   * Where focus should go after the next render.
   *
   * Set by a keypress and claimed by the effect below, rather than focused inline:
   * a keystroke that moves the selection changes which tab is the strip's tab stop,
   * and the node that must be focused is the one React is about to draw.
   */
  const wanted = useRef<string | undefined>(undefined)

  // The drawn tab is kept in view as the strip fills up: a tab that scrolled off
  // the edge is something the author cannot see they have open. The same pass
  // claims a pending focus request.
  useEffect(() => {
    const key = wanted.current
    if (key !== undefined) {
      wanted.current = undefined
      nodes.current.get(key)?.focus()
    } else if (active !== undefined) {
      nodes.current.get(active)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [active, tabs.length])

  if (tabs.length === 0) return null

  /**
   * Move or close from the keyboard.
   *
   * `ArrowLeft` / `ArrowRight` activate the neighbouring tab and take the focus
   * with them, wrapping at the ends; `Delete` / `Backspace` close the focused tab
   * and hand the focus on; `Enter` / `Space` activate, which is what a tab that is
   * reached with Tab expects.
   */
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, tab: OpenTab): void => {
    const key = tabKey(tab)
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onChoose(key)
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      if (tabs.length < 2) return
      const index = tabs.findIndex(entry => tabKey(entry) === key)
      const step = event.key === 'ArrowRight' ? 1 : -1
      const next = tabs[(index + step + tabs.length) % tabs.length]
      if (next === undefined) return
      const nextKey = tabKey(next)
      wanted.current = nextKey
      onChoose(nextKey)
      return
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      // Worked out before the close lands, because after it the list no longer
      // knows where the closed tab was.
      const after = nextActive(tabs, key, active)
      wanted.current = after
      onClose(key)
    }
  }

  // The row is two boxes: the strip, which scrolls sideways, and the drawn file's
  // count at its right end, which must not be carried off when the tabs overflow.
  return React.createElement('div', {
    className: 'dsh-notebook-tabs',
  },
  React.createElement('div', {
    className: 'dsh-notebook-tabList',
    role: 'tablist',
    'aria-label': t('openTabs'),
    'aria-orientation': 'horizontal',
  }, ...tabs.map((tab) => {
    const key = tabKey(tab)
    const name = tabDisplayName(tabs, tab, t)
    const isActive = key === active
    const dirty = isFileTab(tab) && tab.dirty
    const closeLabel = isChatTab(tab) ? t('closeChat') : t('closeFile')
    const chatState = isChatTab(tab)
      ? tab.error !== undefined ? 'error' : tab.loading ? 'loading' : 'ready'
      : undefined
    // An AI tab's name already carries its number or restored title:
    // `关闭 AI 对话 1`, not the doubled `关闭 AI 对话 AI 对话 1` a shared
    // `${label} ${name}` would build. A restored conversation names its title.
    const closeName = isChatTab(tab)
      ? tab.title !== undefined && tab.title.length > 0 ? tab.title : String(tab.ordinal)
      : name
    return React.createElement('div', {
      key,
      id: tabElementId(key),
      className: 'dsh-notebook-tab',
      role: 'tab',
      title: isFileTab(tab) ? tab.path : name,
      // Said explicitly rather than left to the children: `role=tab` treats its
      // contents as presentational, so the close button inside would otherwise be
      // the only thing a name is computed from — and the unsaved state would be
      // silent, because the dot is decorative.
      'aria-label': dirty ? `${name}${t('unsavedSuffix')}` : name,
      'aria-selected': isActive ? 'true' : 'false',
      'aria-controls': PAGE_ID,
      'data-active': isActive ? 'true' : 'false',
      'data-tab-key': key,
      'data-tab-kind': tab.kind,
      ...(chatState === undefined ? {} : { 'data-chat-state': chatState }),
      ...(isFileTab(tab) ? { 'data-tab-path': tab.path, 'data-dirty': dirty ? 'true' : 'false' } : {}),
      // Roving tab index: one stop for the whole strip, on the tab that is drawn.
      tabIndex: isActive ? 0 : -1,
      ref: (node: HTMLElement | null) => {
        if (node === null) nodes.current.delete(key)
        else nodes.current.set(key, node)
      },
      onClick: () => { onChoose(key) },
      // Middle-click closes, the gesture every editor's tab strip has. The press is
      // stopped as well as the click: Windows would otherwise start autoscroll on
      // the button-down and never let the tab strip see the `auxclick`.
      onMouseDown: (event: React.MouseEvent<HTMLDivElement>) => {
        if (event.button === 1) event.preventDefault()
      },
      onAuxClick: (event: React.MouseEvent<HTMLDivElement>) => {
        if (event.button !== 1) return
        event.preventDefault()
        onClose(key)
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => { onKeyDown(event, tab) },
    },
    // The tree's own drawing for a file name; the toolbar's bubble for a chat.
    isChatTab(tab)
      ? React.createElement(ChatIcon, { size: TAB_ICON_SIZE })
      : React.createElement(TreeIcon, { name: fileNameOf(isFileTab(tab) ? tab.path : ''), size: TAB_ICON_SIZE }),
    React.createElement('span', { className: 'dsh-notebook-tabName' }, name),
    // The dot marks an unsaved file tab *other than the drawn one*: the toolbar's
    // 未保存 already says the file on screen has pending changes, and two marks for
    // the same fact in the same band read as two problems.
    dirty && !isActive ? React.createElement('span', { className: 'dsh-notebook-tabDot', 'aria-hidden': true }) : null,
    // A conversation that failed to start marks its tab too, so a background
    // failure is not hidden just because another tab is drawn.
    chatState === 'error'
      ? React.createElement('span', { className: 'dsh-notebook-tabDot', 'data-tone': 'error', 'aria-hidden': true })
      : null,
    React.createElement('button', {
      type: 'button',
      className: 'dsh-notebook-tabClose',
      title: closeLabel,
      'aria-label': `${closeLabel} ${closeName}`,
      // Reachable from the tab that is drawn, and out of the way for the rest: the
      // keyboard's way to close any tab is `Delete` on it.
      tabIndex: isActive ? 0 : -1,
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        // Without this the tab underneath would also be activated, and a close
        // followed by an immediate re-open reads as "the button did nothing".
        event.stopPropagation()
        onClose(key)
      },
    }, '×'))
  })),
  meta === undefined || meta === null ? null : React.createElement('div', { className: 'dsh-notebook-tabMeta' }, meta))
}
