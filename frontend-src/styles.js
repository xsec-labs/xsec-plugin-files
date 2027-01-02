import { themeStyles } from "./theme.js";

export const styles = `${themeStyles}
html, body, [data-xsec-plugin-root] { height: 100%; }
body { overflow: hidden; }
[hidden] { display: none !important; }
.ui-button.is-danger { background: var(--ui-danger); color: var(--ui-surface); }
.ui-button.is-danger:hover:not(:disabled) { background: var(--ui-danger); opacity: .9; }
.ui-empty-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.ui-toast.is-error { border-radius: var(--ui-radius-panel); }
.ui-toast.is-error svg { color: var(--ui-danger); }
.ui-toast.is-error span { white-space: normal; overflow-wrap: anywhere; }

.pf { position: relative; display: flex; flex-direction: column; height: 100vh; overflow: hidden; background: var(--ui-surface); }
.pf > .ui-empty { flex: 1; }

/* 页签 */
.tabs { display: flex; flex: 0 0 auto; gap: 4px; overflow-x: auto; padding: 6px 8px; border-bottom: 1px solid var(--ui-hairline); scrollbar-width: none; }
.tabs::-webkit-scrollbar { display: none; }
.tab { display: flex; flex: 0 0 auto; align-items: center; max-width: 220px; height: 28px; padding-right: 4px; border-radius: var(--ui-radius); color: var(--ui-muted); }
.tab:hover { background: var(--ui-hover); }
.tab.is-active { background: var(--ui-subtle); color: var(--ui-text); }
.tab-main { display: flex; min-width: 0; height: 100%; align-items: center; gap: 6px; padding: 0 4px 0 8px; border: 0; background: transparent; color: inherit; cursor: pointer; }
.tab-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab.is-preview .tab-main span { font-style: italic; }
.tab-close.ui-button { width: 20px; height: 20px; border-radius: 5px; opacity: 0; }
.tab:hover .tab-close, .tab.is-active .tab-close, .tab-close:focus-visible { opacity: 1; }

/* 路径栏：面包屑在左，当前文件的操作在右。 */
.bar { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; height: 44px; padding: 0 8px; border-bottom: 1px solid var(--ui-hairline); }
.crumbs { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.crumbs::-webkit-scrollbar { display: none; }
.crumbs-inner { display: flex; width: max-content; align-items: center; gap: 2px; }
.crumb { max-width: 220px; overflow: hidden; padding: 2px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--ui-muted); cursor: pointer; text-overflow: ellipsis; white-space: nowrap; }
.crumb:hover { background: var(--ui-hover); color: var(--ui-text); }
.crumb.is-last { color: var(--ui-text); font-weight: 600; }
.crumb-separator { color: var(--ui-faint); }
.bar-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 2px; }
.bar-actions .ui-button.is-icon { width: 30px; height: 30px; }
.tree-toggle[aria-pressed="true"] { background: var(--ui-subtle); color: var(--ui-text); }
.open-control { display: flex; align-items: center; margin: 0 2px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius); }
.open-control .ui-button { height: 28px; }
.open-main.ui-button { gap: 5px; padding: 0 8px; background: transparent; border-radius: var(--ui-radius) 0 0 var(--ui-radius); }
.open-control .open-more.ui-button { width: 22px; border-left: 1px solid var(--ui-hairline); border-radius: 0 var(--ui-radius) var(--ui-radius) 0; }

.body { display: flex; flex: 1; min-height: 0; }
.preview-pane { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
.preview-body { flex: 1; min-height: 0; overflow: auto; outline: 0; }
.preview-body > .ui-empty { min-height: 100%; }
.splitter { flex: 0 0 5px; margin: 0 -2px; z-index: 1; cursor: col-resize; background: linear-gradient(90deg, transparent 2px, var(--ui-hairline) 2px 3px, transparent 3px); }
.splitter:hover, .splitter:active { background: var(--ui-accent-soft); }

/* 文件树 */
.tree-pane { display: flex; flex: 0 0 var(--tree-width, 260px); flex-direction: column; min-width: 0; min-height: 0; }
.pf.is-narrow .tree-pane { flex: 1; }
.tree-head { display: flex; flex: 0 0 auto; align-items: center; gap: 2px; padding: 6px 6px 0; }
.tree-title { display: flex; flex: 1; min-width: 0; align-items: center; gap: 8px; height: 30px; padding: 0 6px; border: 0; border-radius: var(--ui-radius); background: transparent; cursor: pointer; text-align: left; }
.tree-title:hover { background: var(--ui-hover); }
.tree-title svg { flex: 0 0 auto; color: var(--ui-muted); }
.tree-title strong { overflow: hidden; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.tree-action.ui-button { width: 26px; height: 26px; }
.tree-filter { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; margin: 6px 8px; padding: 0 10px; border: 1px solid var(--ui-border); border-radius: 999px; color: var(--ui-muted); }
.tree-filter:focus-within { border-color: var(--ui-accent); }
.tree-filter svg { flex: 0 0 auto; }
.tree-filter input { flex: 1; min-width: 0; height: 28px; border: 0; background: transparent; outline: 0; }
.tree-list { flex: 1; min-height: 0; overflow: auto; padding: 2px 6px 48px; }
.tree-row {
  position: relative; display: flex; width: 100%; height: 28px; align-items: center; gap: 6px;
  padding: 0 8px 0 calc(var(--depth, 0) * 14px + 4px); border: 0; border-radius: var(--ui-radius);
  background: transparent; cursor: pointer; text-align: left;
}
.tree-row::before {
  content: ""; position: absolute; inset: 0 auto 0 10px; width: calc(var(--depth, 0) * 14px);
  background: repeating-linear-gradient(90deg, var(--ui-hairline) 0 1px, transparent 1px 14px); pointer-events: none;
}
.tree-row:hover { background: var(--ui-hover); }
.tree-row.is-active { background: var(--ui-subtle); }
.tree-row:focus-visible { outline-offset: -2px; }
.tree-chevron { display: grid; flex: 0 0 12px; place-items: center; color: var(--ui-faint); }
.tree-chevron.is-open { transform: rotate(90deg); }
.tree-icon { display: grid; flex: 0 0 16px; place-items: center; color: var(--ui-muted); }
.tree-icon.is-directory { color: var(--ui-accent); }
.tree-name { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tree-secondary { flex: 1 1 0; min-width: 0; overflow: hidden; color: var(--ui-muted); font-size: var(--ui-font-sm); text-overflow: ellipsis; white-space: nowrap; }
.tree-row.is-editing { cursor: default; }
.tree-input { flex: 1; min-width: 0; height: 24px; padding: 0 6px; border: 1px solid var(--ui-accent); border-radius: 6px; background: var(--ui-surface); outline: 0; }
.tree-more { margin: 8px 6px; color: var(--ui-muted); font-size: var(--ui-font-sm); }
.tree-list .ui-skeleton { padding: 6px 8px 6px calc(var(--depth, 0) * 14px + 24px); }
.tree-list .ui-notice { margin: 4px 0 4px calc(var(--depth, 0) * 14px); }
.tree-list .ui-empty { min-height: 140px; }

.file-icon { flex: 0 0 auto; color: var(--ui-muted); }
.tone-blue { color: #3b82f6; } .tone-yellow { color: #c28a00; } .tone-green { color: #2f9e5f; } .tone-cyan { color: #0f9db5; }
.tone-orange { color: #e0701b; } .tone-purple { color: #8b5cf6; } .tone-red { color: #e5484d; } .tone-gray { color: var(--ui-muted); }

/* 代码 */
.code { min-height: 100%; padding: 6px 0 48px; font-family: var(--ui-mono); font-size: var(--ui-font-code); line-height: var(--ui-line-code); tab-size: 4; container-type: inline-size; }
.code-line { position: relative; display: grid; min-width: max-content; grid-template-columns: 24px calc(var(--line-digits, 3) * 1ch + 16px) minmax(200px, 1fr); }
.code.is-wrapped .code-line { min-width: 0; grid-template-columns: 24px calc(var(--line-digits, 3) * 1ch + 16px) minmax(0, 1fr); }
.code.is-wrapped .code-line code { white-space: pre-wrap; overflow-wrap: anywhere; }
.code-line:hover { background: var(--ui-row-hover); }
.code-line.is-commenting { background: var(--ui-accent-soft); box-shadow: inset 2px 0 0 var(--ui-accent); }
.code-line code { padding-right: 16px; font: inherit; white-space: pre; }
.line-number { padding: 0 12px 0 4px; color: var(--ui-muted); font-variant-numeric: tabular-nums; text-align: right; user-select: none; }
.line-comment-trigger {
  display: grid; width: 18px; height: 18px; place-items: center; place-self: start end; margin-top: 1px; padding: 0; border: 0;
  border-radius: 5px; background: var(--ui-accent-fill); color: var(--ui-on-accent); cursor: pointer; opacity: 0; pointer-events: none;
}
.code-line:hover .line-comment-trigger:not(:disabled), .line-comment-trigger:focus-visible { opacity: 1; pointer-events: auto; }
.code-truncated { margin: 0; padding: 10px 16px; border-top: 1px solid var(--ui-hairline); color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-sm); text-align: center; }
.tok-comment { color: var(--ui-muted); font-style: italic; }
.tok-string { color: var(--ui-success); }
.tok-number { color: var(--ui-warning); }
.tok-keyword { color: var(--ui-accent); }
.line-comment {
  position: sticky; left: 12px; grid-column: 1 / -1; width: min(480px, calc(100vw - 24px));
  margin: 6px 0 10px 12px; padding: 12px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-panel);
  background: var(--ui-surface); box-shadow: var(--ui-shadow); font-family: var(--ui-font); font-size: var(--ui-font-size); line-height: 1.45;
}
@supports (width: 1cqw) { .line-comment { width: min(480px, calc(100cqw - 24px)); } }
.line-comment-heading { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; color: var(--ui-muted); }
.line-comment-heading strong { color: var(--ui-text); font-weight: 600; }
.line-comment-heading small { margin-left: auto; padding: 1px 8px; border-radius: 999px; background: var(--ui-subtle); font-size: var(--ui-font-sm); }
.line-comment textarea { display: block; width: 100%; min-height: 72px; resize: vertical; padding: 8px 10px; border: 1px solid transparent; border-radius: var(--ui-radius); background: var(--ui-subtle); line-height: 1.5; }
.line-comment textarea:focus { border-color: var(--ui-accent); background: var(--ui-surface); outline: 0; }
.line-comment-footer { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.line-comment-footer .ui-button:first-of-type { margin-left: auto; }
.line-comment-footer kbd { color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-xs); }

/* 查找 */
.find-bar { display: flex; flex: 0 0 auto; align-items: center; gap: 4px; padding: 4px 8px; border-bottom: 1px solid var(--ui-hairline); color: var(--ui-muted); }
.find-bar input { flex: 1; min-width: 0; height: 28px; padding: 0 8px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius); background: var(--ui-surface); }
.find-bar small { min-width: 44px; font-size: var(--ui-font-sm); font-variant-numeric: tabular-nums; text-align: right; }
.find-action.ui-button { width: 26px; height: 26px; }
.find-match { background: var(--ui-selection); color: inherit; border-radius: 2px; }
.find-match.is-current { background: var(--ui-warning); color: var(--ui-surface); }

/* Markdown */
.markdown { max-width: 860px; padding: 16px 24px 48px; line-height: 1.65; overflow-wrap: anywhere; }
.markdown h1, .markdown h2, .markdown h3, .markdown h4, .markdown h5, .markdown h6 { margin: 20px 0 8px; line-height: 1.3; }
.markdown h1 { font-size: 1.6em; } .markdown h2 { font-size: 1.35em; } .markdown h3 { font-size: 1.15em; }
.markdown h1, .markdown h2 { padding-bottom: 6px; border-bottom: 1px solid var(--ui-hairline); }
.markdown > :first-child { margin-top: 0; }
.markdown p, .markdown ul, .markdown ol, .markdown blockquote, .markdown .md-pre, .markdown .md-table { margin: 0 0 10px; }
.markdown ul, .markdown ol { padding-left: 22px; }
.markdown li.md-task { list-style: none; margin-left: -20px; }
.markdown li.md-task input { margin: 0 6px 0 0; vertical-align: middle; }
.markdown blockquote { padding: 2px 12px; border-left: 3px solid var(--ui-border); color: var(--ui-muted); }
.markdown hr { border: 0; border-top: 1px solid var(--ui-hairline); margin: 16px 0; }
.md-code { padding: 1px 5px; border-radius: 5px; background: var(--ui-subtle); font-family: var(--ui-mono); font-size: .9em; }
.md-pre { overflow: auto; padding: 10px 12px; border-radius: var(--ui-radius); background: var(--ui-subtle); font-family: var(--ui-mono); font-size: var(--ui-font-code); line-height: var(--ui-line-code); }
.md-pre code { font: inherit; }
.md-table { overflow-x: auto; }
.md-table table { border-collapse: collapse; }
.md-table th, .md-table td { padding: 5px 10px; border: 1px solid var(--ui-border); text-align: left; vertical-align: top; overflow-wrap: normal; }
.md-table th { background: var(--ui-subtle); font-weight: 600; }
.md-link { display: inline; padding: 0; border: 0; background: transparent; color: var(--ui-accent); cursor: pointer; text-align: left; text-decoration: underline; }
.md-image { max-width: 100%; }
.md-missing { color: var(--ui-muted); font-style: italic; }

.image-view { display: flex; min-height: 100%; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; }
.image-view img { max-width: 100%; max-height: calc(100vh - 160px); border: 1px solid var(--ui-hairline); background: var(--ui-subtle); object-fit: contain; }
.image-view small { color: var(--ui-muted); font-size: var(--ui-font-sm); }

/* 浮层 */
.menu-backdrop { position: fixed; inset: 0; z-index: 10; }
.menu { position: fixed; min-width: 210px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow: auto; padding: 5px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-panel); background: var(--ui-surface); box-shadow: var(--ui-shadow); visibility: hidden; }
.menu.is-placed { visibility: visible; }
.menu hr { margin: 4px 6px; border: 0; border-top: 1px solid var(--ui-hairline); }
.menu-item { display: flex; width: 100%; height: 28px; align-items: center; gap: 8px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; cursor: pointer; text-align: left; }
.menu-item:hover:not(:disabled), .menu-item:focus-visible { background: var(--ui-hover); outline: 0; }
.menu-item:disabled { cursor: default; opacity: .45; }
.menu-item.is-danger { color: var(--ui-danger); }
.menu-icon { display: grid; flex: 0 0 14px; place-items: center; color: var(--ui-muted); }
.menu-item.is-danger .menu-icon { color: inherit; }
.menu-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.menu-item kbd { color: var(--ui-muted); font-family: var(--ui-font); font-size: var(--ui-font-xs); }
.dialog-backdrop { position: fixed; inset: 0; z-index: 11; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, .35); }
.dialog { width: min(360px, 100%); padding: 16px; border: 1px solid var(--ui-hairline); border-radius: var(--ui-radius-panel); background: var(--ui-surface); box-shadow: var(--ui-shadow); }
.dialog strong { overflow-wrap: anywhere; font-weight: 600; }
.dialog p { margin: 6px 0 14px; color: var(--ui-muted); }
.dialog footer { display: flex; justify-content: flex-end; gap: 8px; }
`;
