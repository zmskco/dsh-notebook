/**
 * Locale dictionaries and the translate fallback.
 *
 * Both dictionaries are registered with the Client locale service at
 * activation, so DSH owns locale switching. The `zh` table is also the
 * fallback the components use when the framework `t` seat is absent or does not
 * know a key, which is what keeps the page readable instead of showing raw keys
 * if composition changes.
 *
 * The product name lives in two files on purpose, and they must agree:
 * `locale/<lang>.json` `meta.title` is the name DSH shows in its plugin
 * inventory, and `panel` here is the name the sidebar entry and the directory
 * column draw. `check:client` compares them, because "the plugin is called one
 * thing in the list and another on the page" is a drift nobody notices until they
 * are looking for the plugin.
 */
export const NS = 'notebook'

export const zh = {
  panel: 'notebook',
  /** The directory column's own heading, which is the product's name. */
  library: 'notebook',
  newFile: '新建文件',
  newDir: '新建目录',
  refresh: '刷新目录',
  reveal: '在资源管理器中打开',
  revealFailed: '无法打开系统资源管理器',
  fileName: '文件名',
  dirName: '目录名',
  untitled: '未命名',
  saved: '已保存',
  unsaved: '未保存',
  chars: '字',
  style: '渲染风格',
  unwritableTitle: '工作区不可写',
  chatNoHost: '这个界面没有提供会话席位，无法在这里嵌入 Harness 对话。',
  resizeSide: '拖动调整目录区宽度（也可用左右方向键）',
  writing: '写作',
  source: '源码',
  /* The two things the source view says about its own colouring. Both are labels
     on the page, not controls: they answer "why is this file one colour" without
     asking the reader to open anything. */
  plainText: '纯文本',
  uncoloured: '未着色',
  fontSize: '字号',
  /* The picker is a row of single characters — 黑, 宋, 霞, 阿 — with the full
     family name on the button's title, because four long names in a 268px column
     wrap into three lines and stop reading as one control. */
  fontSystem: '黑',
  fontSong: '宋',
  fontKai: '霞',
  fontPuhuiti: '阿',
  fontSystemName: '黑体（系统默认：微软雅黑 / 苹方）',
  fontSongName: '宋体',
  fontKaiName: '霞鹜文楷',
  fontPuhuitiName: '阿里巴巴普惠体',
  paperPlain: '简白',
  paperElegant: '雅致',
  paperNight: '黑夜',
  paperGreen: '绿荫',
  /** The toolbar's conversation icon opens a fresh AI tab on every click. */
  newChat: '新建 AI 对话',
  /** The toolbar's history icon opens the list of earlier Sessions. */
  chatHistory: '历史会话',
  /** Shown in the history menu when the workspace has no earlier conversation. */
  chatHistoryEmpty: '当前工作区还没有历史会话',
  /** Marks a history row whose Session is already open in an AI tab. */
  chatOpened: '已打开',
  /** Marks a history row whose Session is running a turn right now. */
  chatRunning: '运行中',
  /** Relative time labels in the history menu. */
  timeJustNow: '刚刚',
  timeMinutesAgo: '{count} 分钟前',
  timeHoursAgo: '{count} 小时前',
  timeDaysAgo: '{count} 天前',
  /** The label AI tabs share; DSH's own name for a fresh blank session. */
  aiChat: 'AI 对话',
  /** Display name of a freshly created AI tab, matching DSH's new-session title. */
  newSession: '新会话',
  /** DSH's label for a non-blank Session whose title has not been generated yet. */
  untitledSession: '未命名',
  /** Close control of an AI tab; file tabs still say closeFile. */
  closeChat: '关闭 AI 对话',
  /** Body of an AI tab while the Host is still creating its Session. */
  startingChat: '正在创建 AI 对话…',
  /** The workspace still has no loaded root, so a new chat has nowhere to open. */
  chatNoWorkspace: '工作区尚未加载，暂时无法创建 AI 对话。',
  /** The tab strip's accessible name; its tabs hold files and AI chats. */
  openTabs: '打开的标签',
  closeFile: '关闭文件',
  /** The toolbar's one gesture for the whole strip, not one tab. */
  closeAll: '关闭所有标签',
  /** Appended to a tab's accessible name when that tab has unsaved changes. */
  unsavedSuffix: '，未保存',
  /** The editor column with no tab open. */
  openHint: '从左侧目录打开一个文件，或点目录标题行的「新建文件」；点工具栏右上角的对话图标可新建 AI 对话，点旁边的历史图标可恢复当前工作区的旧会话。',
  /** A tab whose file is still being read. */
  loadingFile: '正在读取…',
  /**
   * A file the tree lists but the editor cannot open. The row's own suffix, its
   * tooltip, and the page that takes the click's place — the click is answered,
   * the file is not hidden.
   */
  notPreviewable: '不可预览',
  notPreviewableTitle: '这个文件不能在这里预览',
  notPreviewableDetail: '「{name}」是二进制文件（不是文本），笔记本只按文本读写它所在的工作区。文件本身没有被移动或删除，可以用下面的路径在资源管理器里打开。',
  /** The Host stopped listing at its entry cap; part of the workspace is not shown. */
  truncatedTitle: '目录太大，只列出了一部分',
  truncatedDetail: '工作区里的条目超过了单次列出的上限，下面的树是其中的一部分。刷新可以重新读取，但在更大的工作区里建议把不相关的目录移出。',
  /** Closes a notice the author did not ask for and does not need to keep. */
  dismiss: '知道了',
  /* The directory tree's right-click menu. */
  rename: '重命名',
  delete: '删除',
  renameHint: '回车确认，Esc 取消',
  /* The heading's two edit actions, which act on the entry last taken hold of.
     They say which one, because the tree has no third "selected" mark to read it
     from. */
  renameEntry: '重命名「{name}」',
  deleteEntry: '删除「{name}」',
  /** Deletion is the one thing here that typing cannot undo, so it asks first. */
  deleteTitle: '删除',
  deleteFileQuestion: '确定删除「{name}」？此操作无法撤销。',
  deleteFolderQuestion: '确定删除文件夹「{name}」及其中全部内容？此操作无法撤销。',
  deleteConfirm: '删除',
  cancel: '取消',
  /** Shown when the folder's size could not be read; the question still stands. */
  deleteUnknownSize: '无法统计其中的文件数量。',
  deleteFolderCount: '其中共 {count} 个文件。',
} as const

export type StringKey = keyof typeof zh

/** A translate function over this plugin's key set. */
export type T = (key: StringKey) => string

export const en: Record<StringKey, string> = {
  panel: 'notebook',
  library: 'notebook',
  newFile: 'New file',
  newDir: 'New folder',
  refresh: 'Refresh the folder',
  reveal: 'Open in the file manager',
  revealFailed: 'Could not open the file manager',
  fileName: 'File name',
  dirName: 'Folder name',
  untitled: 'Untitled',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  chars: 'chars',
  style: 'Render style',
  unwritableTitle: 'The workspace is not writable',
  chatNoHost: 'This shell exposes no conversation seat, so the harness chat cannot be embedded here.',
  resizeSide: 'Drag to resize the directory column (or use the arrow keys)',
  writing: 'Write',
  source: 'Source',
  plainText: 'Plain text',
  uncoloured: 'Not coloured',
  fontSize: 'Size',
  fontSystem: 'Hei',
  fontSong: 'Song',
  fontKai: 'Kai',
  fontPuhuiti: 'AHP',
  fontSystemName: 'Hei (system default: Microsoft YaHei / PingFang)',
  fontSongName: 'Song (SimSun)',
  fontKaiName: 'LXGW WenKai',
  fontPuhuitiName: 'Alibaba PuHuiTi',
  paperPlain: 'Plain',
  paperElegant: 'Elegant',
  paperNight: 'Night',
  paperGreen: 'Green shade',
  newChat: 'New AI chat',
  chatHistory: 'Chat history',
  chatHistoryEmpty: 'No earlier conversations in this workspace yet',
  chatOpened: 'Open',
  chatRunning: 'Running',
  timeJustNow: 'just now',
  timeMinutesAgo: '{count} min ago',
  timeHoursAgo: '{count} h ago',
  timeDaysAgo: '{count} d ago',
  aiChat: 'AI chat',
  newSession: 'New session',
  untitledSession: 'Untitled',
  closeChat: 'Close AI chat',
  startingChat: 'Starting AI chat…',
  chatNoWorkspace: 'The workspace is not loaded yet, so a new AI chat cannot be started.',
  openTabs: 'Open tabs',
  closeFile: 'Close file',
  closeAll: 'Close all tabs',
  unsavedSuffix: ', unsaved',
  openHint: 'Open a file from the directory on the left, or use “New file” in its heading. The conversation icon at the top right of the editor opens a new AI chat; the history icon beside it restores an earlier conversation of this workspace.',
  loadingFile: 'Reading…',
  notPreviewable: 'not previewable',
  notPreviewableTitle: 'This file cannot be previewed here',
  notPreviewableDetail: '“{name}” is a binary file, not text, so the notebook cannot read it. The file itself has not been moved or deleted; open it in the file manager with the path below.',
  truncatedTitle: 'This folder is too large to list in full',
  truncatedDetail: 'The workspace holds more entries than one listing returns, so the tree below is a part of it. Refreshing reads it again, but a workspace this large is better served by moving unrelated folders out.',
  dismiss: 'Got it',
  rename: 'Rename',
  delete: 'Delete',
  renameHint: 'Enter to confirm, Esc to cancel',
  renameEntry: 'Rename “{name}”',
  deleteEntry: 'Delete “{name}”',
  deleteTitle: 'Delete',
  deleteFileQuestion: 'Delete “{name}”? This cannot be undone.',
  deleteFolderQuestion: 'Delete the folder “{name}” and everything in it? This cannot be undone.',
  deleteConfirm: 'Delete',
  cancel: 'Cancel',
  deleteUnknownSize: 'The number of files inside could not be counted.',
  deleteFolderCount: '{count} file(s) inside.',
}

/** Resolve a key without the framework seat, falling back to Chinese. */
export function fallbackT(key: StringKey): string {
  return zh[key]
}

/** The dictionary set registered with the locale service. */
export const DICTS: Record<string, Record<string, string>> = {
  zh: { ...zh },
  en: { ...en },
}
