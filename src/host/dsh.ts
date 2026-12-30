/**
 * Local declarations of the DSH Host surface this plugin consumes.
 *
 * The plugin deliberately declares these instead of importing
 * `@deepseek-ai/dsh-*`: it is authored outside the DSH source checkout, and
 * those packages are internal build artifacts there. Declaring only what is
 * used keeps the bundle dependency-free, so `dsh plugin add` needs no install
 * script and no version matrix.
 *
 * Every signature below was read from the live services in this profile
 * (`cordis_inspect_query` -> host `Service`), not inferred. When DSH changes a
 * signature, this file is the single place to update.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'

/** A resolved filesystem target. `targetKey` is opaque; never parse it. */
export interface FsTarget {
  targetKey: string
  displayPath: string
}

export interface FsDirEntry {
  name: string
  type: 'file' | 'directory' | 'other'
  target: FsTarget
  version?: string
  size?: number
}

export interface FsInfo {
  version: string
  type: 'file' | 'directory' | 'other'
  size?: number
}

export interface FsWriteOutcome {
  operation: 'create' | 'update'
  version: string
  before: string | null
  after: string
}

/** What a removal reports: the text it removed, or null when no basis was available. */
export interface FsDeleteOutcome {
  before: string | null
}

/**
 * What a move reports.
 *
 * The two effects are separate on purpose: a destination published while the source
 * survives is a successful-but-partial outcome (`sourceDeleted: false`), not a
 * failure, and the caller has to say so rather than assume the move was complete.
 */
export type FsMoveOutcome = {
  sourceBefore: string | null
  destination: FsWriteOutcome
  sourceDeleted: true
} | {
  sourceBefore: string | null
  destination: FsWriteOutcome
  sourceDeleted: false
  sourceFailure: { code: string; message: string }
}

/** Guard for a full-file write; omitting it allows unconditional creation or replacement. */
export type FsWriteIntent =
  | { kind: 'createIfAbsent' }
  | { kind: 'replaceIfVersion'; version: string }

/** Permissions for a new file and the optional guard for a full-file write. */
export interface FsWriteOptions {
  /** POSIX creation mode before the host umask (integer 0o000 through 0o777). Replacements keep the target's rwx bits. */
  readonly createMode: number
  /** Reject an unexpected target or version. Omit to allow unconditional creation or replacement. */
  readonly expected?: FsWriteIntent | undefined
}

export interface SandboxExecutionPolicy {
  mode: 'read-only' | 'workspace-write' | 'danger-full-access'
  workspaceRoot: string
  additionalWritableRoots?: readonly string[]
  sessionId?: string
}

export interface FsService {
  resolve(path: string, opts?: { cwd?: string; signal?: AbortSignal }): Promise<FsTarget>
  readText(target: FsTarget, signal?: AbortSignal): Promise<string>
  /**
   * Read a whole regular file as raw bytes, capped at `maxBytes`; a file known
   * or discovered to exceed the cap fails with `FS_TOO_LARGE` rather than
   * returning a truncated result.
   */
  readBytes(target: FsTarget, signal: AbortSignal | undefined, maxBytes: number): Promise<Uint8Array>
  /** Read one byte window without buffering the whole file. */
  readByteRange(target: FsTarget, range: { offset: number; length: number }, signal?: AbortSignal): Promise<Uint8Array>
  writeText(
    target: FsTarget,
    content: string,
    options: FsWriteOptions,
    signal?: AbortSignal,
    sandboxPolicy?: SandboxExecutionPolicy,
  ): Promise<FsWriteOutcome>
  /**
   * Remove one **regular file**. A directory, or anything else that is not a
   * regular file, fails with `FS_NOT_REGULAR_FILE` — a folder is removed with
   * `node:fs`, which has no provider equivalent (see `story/project.ts`).
   */
  deleteFile(
    target: FsTarget,
    expected?: { version: string },
    signal?: AbortSignal,
    sandboxPolicy?: SandboxExecutionPolicy,
  ): Promise<FsDeleteOutcome>
  /**
   * Publish the source text at the destination, then remove the source.
   *
   * Both are regular files inside one provider; the destination guard follows a
   * write's and the source guard a patch's. Used for renaming, so the rename keeps
   * the file's line endings and file mode instead of re-encoding it.
   */
  moveFile(
    source: FsTarget,
    destination: FsTarget,
    options: {
      hunks?: readonly unknown[]
      expectedSource?: { version: string }
      expectedDestination?: FsWriteIntent
    },
    signal?: AbortSignal,
    sandboxPolicy?: SandboxExecutionPolicy,
  ): Promise<FsMoveOutcome>
  listDir(target: FsTarget, signal?: AbortSignal): Promise<FsDirEntry[]>
  stat(target: FsTarget, signal?: AbortSignal): Promise<FsInfo | undefined>
  contains(parent: FsTarget, child: FsTarget): boolean
  processPath(target: FsTarget): string
}

/** A named HTTP route on the browser carrier. */
export interface WebRoute {
  kind: 'exact' | 'prefix'
  path: string
  handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
}

export interface WebServerService {
  register(route: WebRoute): () => void
}

export type ConnectionFetchMethod = 'GET' | 'HEAD' | 'POST'
export type ConnectionRequestBodyMode = 'buffered' | 'streaming'

export interface ConnectionFetchRoute {
  path: string
  methods: readonly ConnectionFetchMethod[]
  requestBody: ConnectionRequestBodyMode
  fetch: (request: Request) => Promise<Response>
}

export interface ConnectionService {
  readonly fetch: { register(route: ConnectionFetchRoute): () => Promise<void> }
}

/** DSH's three file-sandbox modes, weakest first. */
export type SandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access'

/**
 * The parts of `ctx.sandboxPolicy` this plugin reads.
 *
 * Optional service: a minimal profile need not have one, in which case there is
 * no sandbox to reconcile the novel root with. `workspaceRoot` is the boundary
 * that applies to a call carrying **no session** — which is every write this
 * plugin makes while serving the panel — while tool calls are bounded by their
 * own session's cwd instead.
 */
/**
 * What one capability call asks the policy service for.
 *
 * Structurally DSH's own `SandboxPolicyRequest`: the Session travels whole, not
 * as an id, because the service folds the Session's `sandbox/mode` override and
 * its effective working directory (falling back to `header.cwd`) into the answer.
 */
export interface SandboxPolicyRequest {
  session?: AgentHandle['session']
  /** An approved explicit mode for this one call, which outranks the Session's. */
  mode?: SandboxMode
  /** Enclosing execution identity whose registered escalation outranks the Session's. */
  parent?: symbol
}

export interface SandboxPolicyService {
  readonly defaultMode: SandboxMode
  readonly workspaceRoot: string
  /**
   * The complete policy for one call: the Session's mode (or the deployment
   * default) and its cwd as the boundary, or the deployment root when there is
   * no Session to ask about.
   */
  resolve(request?: SandboxPolicyRequest): SandboxExecutionPolicy
}

/**
 * The parts of `ctx.workingDirectory` this plugin reads.
 *
 * `header.cwd` — the immutable directory a Session was created in — is the
 * workspace, and stays the story root's anchor (`root.ts` uses it on purpose).
 * The *effective* directory is the one the model's own tools resolve against,
 * and the panel moves it into the open story so relative paths land in the book
 * the author is writing: `set` commits a durable `workspace-root/change` and
 * queues the working-directory notice for local tool calls.
 */
export interface WorkingDirectoryService {
  readonly defaultDirectory: string
  /** The effective directory without filesystem I/O; `header.cwd` when unset. */
  get(session: AgentHandle['session']): string
  /** Commit one Session's directory, returning it; rejects when it is not there. */
  set(
    agent: AgentHandle,
    path: string,
    signal?: AbortSignal,
    host?: { readonly id: string; readonly cwd: string } | null,
  ): Promise<string>
}

export interface Logger {
  info(...args: unknown[]): void
  warn(...args: unknown[]): void
  error(...args: unknown[]): void
}

/**
 * The plugin context.
 *
 * `effect` runs its callback inside the owning fiber and treats the returned
 * function as that registration's cleanup; `get` reads an optional service
 * without making the plugin depend on it.
 */
/**
 * One live Agent, as far as this plugin reads it.
 *
 * `session.header.cwd` is the **immutable** directory the Session was created
 * in, which is the workspace the operator opened — the same value
 * `sandboxPolicy.resolve` turns into a session's write boundary. Read through
 * `agents` rather than through a tool's own execution context so the panel and
 * the model resolve the identical workspace.
 */
export interface AgentHandle {
  readonly id: string
  readonly session: { readonly header: { readonly cwd?: string } }
}

/**
 * The parts of `ctx.agents` this plugin reads.
 *
 * Optional service. `get` answers a live Session; `currentInitiator` answers the
 * Agent driving one process-local asynchronous chain, which is what a tool
 * execution can consult when it was handed no agent of its own.
 */
export interface AgentsService {
  get(id: string): AgentHandle | undefined
  currentInitiator(): AgentHandle | undefined
}

export interface PluginContext {
  readonly fs: FsService
  readonly webServer: WebServerService
  readonly connection: ConnectionService
  readonly logger: Logger
  get(name: 'sandboxPolicy'): SandboxPolicyService | undefined
  get(name: 'agents'): AgentsService | undefined
  /**
   * Optional like the rest: a profile with no Session machinery still serves the
   * panel and still writes novels, it just cannot move a Session into its story.
   */
  get(name: 'workingDirectory'): WorkingDirectoryService | undefined
  get(name: string): unknown
  effect(callback: () => (() => void) | void | Promise<() => void | void>, label?: string): () => void
}
