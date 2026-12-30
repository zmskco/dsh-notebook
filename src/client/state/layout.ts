/**
 * Pane layout: how wide the directory column is.
 *
 * The page draws two regions — the directory column and the editor — with one
 * draggable boundary between them. The AI conversation is a tab inside the
 * editor now, so there is no second width and no column visibility flag: this
 * module is the single place that decides what a drag may do and what survives
 * a reload.
 *
 * Kept free of React and of `localStorage` so the arithmetic can be called
 * directly by the artifact check: the interesting failure here is not visual, it
 * is a drag that starves the editor down to nothing.
 */

/** The one width this page stores. */
export interface PaneLayout {
  /** Directory column width in px. */
  side: number
}

/**
 * Directory column bounds.
 *
 * The floor is measured from the heading rather than picked: six 24px icon buttons
 * and the column's own name, with 2px between them and 26px of padding, come to
 * about 220px. Below that the name would have to truncate to make room for the
 * controls, so the column simply does not go there.
 */
export const SIDE_MIN = 240
export const SIDE_MAX = 520
/**
 * What the editor column keeps, whatever the drag asks for.
 *
 * This is the number that makes a drag safe: without it, dragging the directory
 * column to its own maximum on a narrow window would quietly squeeze the file or
 * conversation the author is reading down to zero.
 */
export const PROSE_MIN = 360

/** Opening width. 300 clears the heading's six icons and its name with room to spare. */
export const DEFAULT_LAYOUT: PaneLayout = { side: 300 }

/** Storage key, namespaced like the remembered story so it cannot collide. */
const KEY = 'dsh-notebook:layout'

/**
 * Fit a width into its bounds.
 * @param value - the wanted width; anything non-finite falls back to `min`.
 * @param min - the smallest allowed width.
 * @param max - the largest allowed width, ignored when below `min`.
 * @returns a whole number of px inside the bounds.
 */
export function clampPane(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(Math.max(Math.round(value), min), Math.max(min, max))
}

/**
 * How wide the directory column may become without eating the rest of the row.
 * @param total - the measured width of the row, in px.
 * @param reserved - what the row must still hold besides this region.
 * @param min - the floor, returned when `total` is unusable.
 * @returns the ceiling in px, never below `min`.
 */
export function paneCeiling(total: number, reserved: number, min: number): number {
  if (!Number.isFinite(total) || total <= 0) return min
  return Math.max(min, total - reserved)
}

/**
 * Apply a directory-column drag.
 *
 * `next` is the width the drag asked for, before any bound: the caller clamps
 * nothing, because only this function knows what the rest of the row needs. The
 * editor always keeps {@link PROSE_MIN}; that is the whole promise of this
 * function.
 * @param layout - the layout as it stands.
 * @param next - the wanted width in px, unclamped.
 * @param total - the measured row width; `0` when it could not be measured.
 * @returns the layout to render.
 */
export function resizePane(layout: PaneLayout, next: number, total: number): PaneLayout {
  const bound = Math.min(SIDE_MAX, paneCeiling(total, PROSE_MIN, SIDE_MIN))
  return { ...layout, side: clampPane(next, SIDE_MIN, bound) }
}

/**
 * Read a stored layout.
 *
 * Tolerant on purpose: this value can come from an older build, from a
 * hand-edited console, or from another tab mid-upgrade, and none of those may
 * stop the panel from rendering. Anything unusable falls back per field; the
 * `chat` and `talking` flags a build from before the tabbed conversation stored
 * are ignored, because there is no conversation column to size or hide.
 * @param raw - the stored JSON, if any.
 * @returns the layout to start from.
 */
export function readLayout(raw: string | null | undefined): PaneLayout {
  if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_LAYOUT
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return DEFAULT_LAYOUT
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return DEFAULT_LAYOUT
  const value = parsed as Partial<Record<keyof PaneLayout, unknown>>
  return {
    side: typeof value.side === 'number' ? clampPane(value.side, SIDE_MIN, SIDE_MAX) : DEFAULT_LAYOUT.side,
  }
}

/**
 * The stored layout, if storage is usable at all.
 * @returns the layout to start from.
 */
export function loadLayout(): PaneLayout {
  try {
    return readLayout(globalThis.localStorage?.getItem(KEY))
  } catch {
    return DEFAULT_LAYOUT
  }
}

/**
 * Store a layout.
 *
 * Called after a drag settles rather than on every move: this write is
 * synchronous, and a pointermove fires dozens of times a second.
 * @param layout - the layout to remember.
 */
export function saveLayout(layout: PaneLayout): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(layout))
  } catch {
    // Storage can be unavailable — disabled, full, or an opaque origin. Pane
    // widths are a convenience; failing to store them must not break a page that
    // otherwise works.
  }
}
