import "./styles.css";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
  baseKeymap,
  chainCommands,
  exitCode,
  lift,
  setBlockType,
  toggleMark,
  wrapIn,
} from "prosemirror-commands";
import { history, redo, undo } from "prosemirror-history";
import {
  InputRule,
  ellipsis,
  emDash,
  inputRules,
  smartQuotes,
  textblockTypeInputRule,
  undoInputRule,
  wrappingInputRule,
} from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import { defaultMarkdownParser, defaultMarkdownSerializer, schema } from "prosemirror-markdown";
import { liftListItem, sinkListItem, wrapInList } from "prosemirror-schema-list";

const app = document.querySelector("#app");
const storageKey = "markit-editor-draft";

const state = {
  editorView: null,
  fileName: "untitled.md",
  fileHandle: null,
  dirty: false,
  saveTimer: null,
};

app.innerHTML = `
  <div class="shell">
    <header class="hero">
      <div class="hero-copy">
        <span class="eyebrow">Markdown WYSIWYG</span>
        <h1>Markit Editor</h1>
        <p>直接编辑排版后的内容，保留 Markdown 导入导出能力，输入 <code># </code>、<code>- </code>、<code>&gt; </code>、<code>1. </code>、<code>\`\`\`</code> 会即时转成对应结构。</p>
      </div>
      <div class="hero-actions">
        <button type="button" data-action="new">新建</button>
        <button type="button" data-action="open">打开 .md</button>
        <button type="button" class="primary" data-action="save">保存 .md</button>
        <button type="button" data-action="export-pdf">导出 PDF</button>
      </div>
    </header>

    <section class="toolbar" aria-label="编辑工具栏">
      <button type="button" data-command="undo">撤销</button>
      <button type="button" data-command="redo">重做</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" data-command="paragraph">正文</button>
      <button type="button" data-command="h1">H1</button>
      <button type="button" data-command="h2">H2</button>
      <button type="button" data-command="h3">H3</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" data-command="bold">粗体</button>
      <button type="button" data-command="italic">斜体</button>
      <button type="button" data-command="inline-code">行内代码</button>
      <button type="button" data-command="link">链接</button>
      <span class="toolbar-divider" aria-hidden="true"></span>
      <button type="button" data-command="blockquote">引用</button>
      <button type="button" data-command="bullet-list">无序列表</button>
      <button type="button" data-command="ordered-list">有序列表</button>
      <button type="button" data-command="code-block">代码块</button>
      <button type="button" data-command="divider">分隔线</button>
    </section>

    <main class="workspace">
      <section class="editor-shell" id="editor-shell" aria-label="编辑区域">
        <div class="paper">
          <div id="editor-host" class="editor-host"></div>
        </div>
      </section>

      <aside class="sidebar">
        <section class="panel">
          <div class="panel-header">
            <h2>文档信息</h2>
            <span id="dirty-badge" class="badge">已保存</span>
          </div>
          <dl class="meta">
            <div>
              <dt>文件名</dt>
              <dd id="file-name">untitled.md</dd>
            </div>
            <div>
              <dt>字数</dt>
              <dd id="word-count">0</dd>
            </div>
            <div>
              <dt>块数</dt>
              <dd id="block-count">0</dd>
            </div>
            <div>
              <dt>快捷键</dt>
              <dd>Ctrl/Cmd + S / O / P / B / I</dd>
            </div>
          </dl>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h2>Markdown</h2>
            <button type="button" data-action="copy-markdown">复制</button>
          </div>
          <pre id="markdown-output" class="markdown-output"></pre>
        </section>

        <section class="panel shortcut-panel">
          <h2>输入规则</h2>
          <ul>
            <li><code># 空格</code> 到 <code>### 空格</code>：标题</li>
            <li><code>- 空格</code>：无序列表</li>
            <li><code>1. 空格</code>：有序列表</li>
            <li><code>&gt; 空格</code>：引用</li>
            <li><code>\`\`\`</code>：代码块</li>
            <li><code>**text**</code>、<code>*text*</code>、<code>\`code\`</code>：行内格式</li>
          </ul>
        </section>
      </aside>
    </main>

    <footer class="statusbar">
      <span id="status-text">就绪</span>
      <span>推荐使用 Edge 或 Chrome；保存文件统一输出为 <code>.md</code>。</span>
    </footer>
  </div>

  <input id="file-input" type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" hidden>
`;

const elements = {
  editorShell: document.querySelector("#editor-shell"),
  editorHost: document.querySelector("#editor-host"),
  fileInput: document.querySelector("#file-input"),
  markdownOutput: document.querySelector("#markdown-output"),
  fileName: document.querySelector("#file-name"),
  wordCount: document.querySelector("#word-count"),
  blockCount: document.querySelector("#block-count"),
  dirtyBadge: document.querySelector("#dirty-badge"),
  statusText: document.querySelector("#status-text"),
};

const nodes = schema.nodes;
const marks = schema.marks;

function setStatus(message) {
  elements.statusText.textContent = message;
}

function isEmptyDoc(doc) {
  return doc.childCount === 1 && doc.firstChild.type === nodes.paragraph && doc.firstChild.content.size === 0;
}

function countWords(text) {
  const cjkCount = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const latinCount = (text.replace(/[\u3400-\u9fff]/g, " ").match(/[A-Za-z0-9_'-]+/g) || []).length;
  return cjkCount + latinCount;
}

function persistDraft(markdown) {
  window.clearTimeout(state.saveTimer);
  state.saveTimer = window.setTimeout(() => {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        markdown,
        fileName: state.fileName,
        timestamp: Date.now(),
      })
    );
  }, 120);
}

function isMarkActive(editorState, markType) {
  const { empty, from, to, $from } = editorState.selection;
  if (empty) {
    return !!markType.isInSet(editorState.storedMarks || $from.marks());
  }
  return editorState.doc.rangeHasMark(from, to, markType);
}

function findParentNode(editorState, nodeType) {
  const { $from } = editorState.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    if ($from.node(depth).type === nodeType) {
      return $from.node(depth);
    }
  }
  return null;
}

function isBlockActive(editorState, nodeType, attrs = null) {
  const { $from, to, node } = editorState.selection;
  if (node) {
    return node.hasMarkup(nodeType, attrs);
  }
  const parent = findParentNode(editorState, nodeType);
  if (parent) {
    if (!attrs) {
      return true;
    }
    return Object.entries(attrs).every(([key, value]) => parent.attrs[key] === value);
  }
  return to <= $from.end() && $from.parent.hasMarkup(nodeType, attrs);
}

function markInputRule(regexp, markType, getAttrs = null) {
  return new InputRule(regexp, (editorState, match, start, end) => {
    const attrs = typeof getAttrs === "function" ? getAttrs(match) : getAttrs;
    if (attrs === false) {
      return null;
    }

    const capture = match[1];
    if (!capture) {
      return null;
    }

    const fullMatch = match[0];
    const textStart = start + fullMatch.indexOf(capture);
    const textEnd = textStart + capture.length;
    const tr = editorState.tr;

    if (textEnd < end) {
      tr.delete(textEnd, end);
    }
    if (textStart > start) {
      tr.delete(start, textStart);
    }

    tr.addMark(start, start + capture.length, markType.create(attrs || undefined));
    tr.removeStoredMark(markType);
    return tr;
  });
}

function linkInputRule(regexp, markType) {
  return new InputRule(regexp, (editorState, match, start, end) => {
    const [, label, href] = match;
    if (!label || !href) {
      return null;
    }

    const textStart = start + 1;
    const textEnd = textStart + label.length;
    const tr = editorState.tr;

    tr.delete(textEnd, end);
    tr.delete(start, textStart);
    tr.addMark(start, start + label.length, markType.create({ href, title: null }));
    tr.removeStoredMark(markType);
    return tr;
  });
}

function canInsert($pos, nodeType) {
  for (let depth = $pos.depth; depth >= 0; depth -= 1) {
    const index = $pos.index(depth);
    if ($pos.node(depth).canReplaceWith(index, index, nodeType)) {
      return true;
    }
  }
  return false;
}

function insertDivider(editorState, dispatch) {
  const { $from } = editorState.selection;
  if (!canInsert($from, nodes.horizontal_rule)) {
    return false;
  }

  if (dispatch) {
    dispatch(editorState.tr.replaceSelectionWith(nodes.horizontal_rule.create()).scrollIntoView());
  }
  return true;
}

function createPlugins() {
  const rules = [
    textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (match) => ({ level: match[1].length })),
    wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
    wrappingInputRule(/^\s*([-+*])\s$/, nodes.bullet_list),
    wrappingInputRule(
      /^(\d+)\.\s$/,
      nodes.ordered_list,
      (match) => ({ order: Number(match[1]) }),
      (match, wrappedNode) => wrappedNode.childCount + wrappedNode.attrs.order === Number(match[1])
    ),
    textblockTypeInputRule(/^```$/, nodes.code_block),
    markInputRule(/\*\*([^*]+)\*\*$/, marks.strong),
    markInputRule(/__([^_]+)__$/, marks.strong),
    markInputRule(/\*([^*\n]+)\*$/, marks.em),
    markInputRule(/_([^_\n]+)_$/, marks.em),
    markInputRule(/`([^`\n]+)`$/, marks.code),
    linkInputRule(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/, marks.link),
    ellipsis,
    emDash,
    ...smartQuotes,
  ];

  const bindings = {
    "Mod-z": undo,
    "Shift-Mod-z": redo,
    "Mod-y": redo,
    Backspace: chainCommands(undoInputRule, baseKeymap.Backspace),
    "Mod-b": toggleMark(marks.strong),
    "Mod-i": toggleMark(marks.em),
    "Mod-`": toggleMark(marks.code),
    "Mod-Alt-1": setBlockType(nodes.heading, { level: 1 }),
    "Mod-Alt-2": setBlockType(nodes.heading, { level: 2 }),
    "Mod-Alt-3": setBlockType(nodes.heading, { level: 3 }),
    "Mod-Shift-7": wrapInList(nodes.ordered_list),
    "Mod-Shift-8": wrapInList(nodes.bullet_list),
    Tab: sinkListItem(nodes.list_item),
    "Shift-Tab": liftListItem(nodes.list_item),
    "Mod-Enter": exitCode,
  };

  return [
    inputRules({ rules }),
    keymap(bindings),
    keymap(baseKeymap),
    history(),
  ];
}

function createEditorState(markdown = "") {
  return EditorState.create({
    schema,
    doc: defaultMarkdownParser.parse(markdown || ""),
    plugins: createPlugins(),
  });
}

function serializeMarkdown() {
  return defaultMarkdownSerializer.serialize(state.editorView.state.doc);
}

function syncPanels(statusMessage = null) {
  const markdown = serializeMarkdown();
  const plainText = state.editorView.state.doc.textContent.trim();
  const blockCount = state.editorView.state.doc.childCount;
  const toolbarState = {
    paragraph: isBlockActive(state.editorView.state, nodes.paragraph),
    h1: isBlockActive(state.editorView.state, nodes.heading, { level: 1 }),
    h2: isBlockActive(state.editorView.state, nodes.heading, { level: 2 }),
    h3: isBlockActive(state.editorView.state, nodes.heading, { level: 3 }),
    bold: isMarkActive(state.editorView.state, marks.strong),
    italic: isMarkActive(state.editorView.state, marks.em),
    "inline-code": isMarkActive(state.editorView.state, marks.code),
    blockquote: !!findParentNode(state.editorView.state, nodes.blockquote),
    "bullet-list": !!findParentNode(state.editorView.state, nodes.bullet_list),
    "ordered-list": !!findParentNode(state.editorView.state, nodes.ordered_list),
    "code-block": isBlockActive(state.editorView.state, nodes.code_block),
  };

  elements.markdownOutput.textContent = markdown;
  elements.fileName.textContent = state.fileName;
  elements.wordCount.textContent = String(countWords(plainText));
  elements.blockCount.textContent = String(blockCount);
  elements.dirtyBadge.textContent = state.dirty ? "未保存" : "已保存";
  elements.dirtyBadge.classList.toggle("is-dirty", state.dirty);
  elements.editorShell.classList.toggle("is-empty", isEmptyDoc(state.editorView.state.doc));

  document.querySelectorAll("[data-command]").forEach((button) => {
    button.classList.toggle("is-active", !!toolbarState[button.dataset.command]);
  });

  persistDraft(markdown);
  if (statusMessage) {
    setStatus(statusMessage);
  }
}

function setDirty(value, statusMessage = null) {
  state.dirty = value;
  syncPanels(statusMessage);
}

function focusEditor() {
  state.editorView.focus();
}

function loadMarkdown(markdown, { fileName = state.fileName, dirty = false, statusMessage = "文档已载入" } = {}) {
  state.fileName = fileName;
  state.editorView.updateState(createEditorState(markdown));
  state.dirty = dirty;
  syncPanels(statusMessage);
  focusEditor();
}

function applyCommand(command) {
  const { editorView } = state;
  const currentState = editorView.state;
  const dispatch = editorView.dispatch.bind(editorView);

  const run = (cmd, successMessage) => {
    if (cmd(currentState, dispatch)) {
      focusEditor();
      syncPanels(successMessage);
    }
  };

  switch (command) {
    case "undo":
      run(undo, "已撤销");
      return;
    case "redo":
      run(redo, "已重做");
      return;
    case "paragraph":
      run(setBlockType(nodes.paragraph), "已切换为正文");
      return;
    case "h1":
      run(
        isBlockActive(currentState, nodes.heading, { level: 1 })
          ? setBlockType(nodes.paragraph)
          : setBlockType(nodes.heading, { level: 1 }),
        "标题级别已更新"
      );
      return;
    case "h2":
      run(
        isBlockActive(currentState, nodes.heading, { level: 2 })
          ? setBlockType(nodes.paragraph)
          : setBlockType(nodes.heading, { level: 2 }),
        "标题级别已更新"
      );
      return;
    case "h3":
      run(
        isBlockActive(currentState, nodes.heading, { level: 3 })
          ? setBlockType(nodes.paragraph)
          : setBlockType(nodes.heading, { level: 3 }),
        "标题级别已更新"
      );
      return;
    case "bold":
      run(toggleMark(marks.strong), "粗体已更新");
      return;
    case "italic":
      run(toggleMark(marks.em), "斜体已更新");
      return;
    case "inline-code":
      run(toggleMark(marks.code), "行内代码已更新");
      return;
    case "blockquote":
      run(findParentNode(currentState, nodes.blockquote) ? lift : wrapIn(nodes.blockquote), "引用块已更新");
      return;
    case "bullet-list":
      run(
        findParentNode(currentState, nodes.bullet_list) ? liftListItem(nodes.list_item) : wrapInList(nodes.bullet_list),
        "列表已更新"
      );
      return;
    case "ordered-list":
      run(
        findParentNode(currentState, nodes.ordered_list) ? liftListItem(nodes.list_item) : wrapInList(nodes.ordered_list),
        "列表已更新"
      );
      return;
    case "code-block":
      run(
        isBlockActive(currentState, nodes.code_block) ? setBlockType(nodes.paragraph) : setBlockType(nodes.code_block),
        "代码块已更新"
      );
      return;
    case "divider":
      run(insertDivider, "已插入分隔线");
      return;
    default:
      return;
  }
}

function insertLink() {
  const { editorView } = state;
  const { selection } = editorView.state;
  const selectedText = selection.empty ? "" : editorView.state.doc.textBetween(selection.from, selection.to, "\n");
  const url = window.prompt("输入链接地址", "https://");

  if (!url) {
    return;
  }

  const tr = editorView.state.tr;

  if (selection.empty) {
    const label = window.prompt("输入链接文本", "新链接") || "新链接";
    tr.insertText(label, selection.from, selection.to);
    tr.addMark(selection.from, selection.from + label.length, marks.link.create({ href: url, title: null }));
    tr.setSelection(TextSelection.create(tr.doc, selection.from + label.length));
  } else {
    tr.addMark(selection.from, selection.to, marks.link.create({ href: url, title: null }));
  }

  editorView.dispatch(tr.scrollIntoView());
  focusEditor();
  syncPanels(selectedText ? "链接已更新" : "链接已插入");
}

async function copyMarkdown() {
  const markdown = serializeMarkdown();
  if (!navigator.clipboard?.writeText) {
    setStatus("当前环境不支持直接复制，请手动复制右侧 Markdown。");
    return;
  }

  await navigator.clipboard.writeText(markdown);
  setStatus("Markdown 已复制到剪贴板");
}

function confirmDiscard() {
  return !state.dirty || window.confirm("当前文档有未保存内容，确定继续操作吗？");
}

async function openMarkdown() {
  if (!confirmDiscard()) {
    return;
  }

  if ("showOpenFilePicker" in window) {
    try {
      const [fileHandle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: "Markdown 文件",
            accept: {
              "text/markdown": [".md", ".markdown"],
              "text/plain": [".txt"],
            },
          },
        ],
      });

      const file = await fileHandle.getFile();
      const markdown = await file.text();
      state.fileHandle = fileHandle;
      loadMarkdown(markdown, {
        fileName: file.name || "opened.md",
        dirty: false,
        statusMessage: `已打开 ${file.name}`,
      });
      return;
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error(error);
      }
    }
  }

  elements.fileInput.click();
}

async function saveMarkdown() {
  const markdown = serializeMarkdown();
  const safeName = state.fileName.endsWith(".md") ? state.fileName : `${state.fileName.replace(/\.[^.]+$/, "")}.md`;

  if ("showSaveFilePicker" in window) {
    try {
      const handle =
        state.fileHandle ||
        (await window.showSaveFilePicker({
          suggestedName: safeName,
          types: [
            {
              description: "Markdown 文件",
              accept: {
                "text/markdown": [".md"],
              },
            },
          ],
        }));

      const writable = await handle.createWritable();
      await writable.write(markdown);
      await writable.close();
      state.fileHandle = handle;
      state.fileName = handle.name || safeName;
      setDirty(false, `已保存到 ${state.fileName}`);
      return;
    } catch (error) {
      if (error?.name !== "AbortError") {
        console.error(error);
      }
    }
  }

  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = safeName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(anchor.href), 400);
  state.fileName = safeName;
  setDirty(false, "已下载 Markdown 文件");
}

function exportPdf() {
  document.title = state.fileName.replace(/\.md$/i, "") || "markit-document";
  setStatus("正在调用打印面板，请在系统窗口中选择“保存为 PDF”。");
  window.print();
}

function createNewDocument() {
  if (!confirmDiscard()) {
    return;
  }
  state.fileHandle = null;
  loadMarkdown("", {
    fileName: "untitled.md",
    dirty: false,
    statusMessage: "已新建空白文档",
  });
}

function installEditor() {
  state.editorView = new EditorView(elements.editorHost, {
    state: createEditorState(""),
    dispatchTransaction(transaction) {
      const nextState = state.editorView.state.apply(transaction);
      state.editorView.updateState(nextState);

      if (transaction.docChanged) {
        state.dirty = true;
        syncPanels("内容已更新");
      } else {
        syncPanels();
      }
    },
    attributes: {
      class: "ProseMirror",
      spellcheck: "false",
    },
  });

  state.editorView.dom.addEventListener("focus", () => setStatus("正在编辑文档"));
}

function restoreDraft() {
  const raw = localStorage.getItem(storageKey);
  if (!raw) {
    loadMarkdown("", {
      fileName: "untitled.md",
      dirty: false,
      statusMessage: "可以开始编辑了",
    });
    return;
  }

  try {
    const draft = JSON.parse(raw);
    loadMarkdown(draft.markdown || "", {
      fileName: draft.fileName || "untitled.md",
      dirty: false,
      statusMessage: "已恢复上次草稿",
    });
  } catch (error) {
    console.error(error);
    loadMarkdown("", {
      fileName: "untitled.md",
      dirty: false,
      statusMessage: "可以开始编辑了",
    });
  }
}

function handleToolbarClick(event) {
  const button = event.target.closest("button");
  if (!button) {
    return;
  }

  const { action, command } = button.dataset;
  if (action) {
    if (action === "new") {
      createNewDocument();
      return;
    }
    if (action === "open") {
      openMarkdown();
      return;
    }
    if (action === "save") {
      saveMarkdown();
      return;
    }
    if (action === "export-pdf") {
      exportPdf();
      return;
    }
    if (action === "copy-markdown") {
      copyMarkdown().catch((error) => {
        console.error(error);
        setStatus("复制失败，请手动复制右侧 Markdown。");
      });
    }
    return;
  }

  if (command === "link") {
    insertLink();
    return;
  }

  if (command) {
    applyCommand(command);
  }
}

function handleFileSelection(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }

  file
    .text()
    .then((markdown) => {
      state.fileHandle = null;
      loadMarkdown(markdown, {
        fileName: file.name || "opened.md",
        dirty: false,
        statusMessage: `已打开 ${file.name}`,
      });
      elements.fileInput.value = "";
    })
    .catch((error) => {
      console.error(error);
      setStatus("文件读取失败");
    });
}

function handleKeyboard(event) {
  if (!(event.ctrlKey || event.metaKey)) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "s") {
    event.preventDefault();
    saveMarkdown();
    return;
  }
  if (key === "o") {
    event.preventDefault();
    openMarkdown();
    return;
  }
  if (key === "p") {
    event.preventDefault();
    exportPdf();
  }
}

window.addEventListener("beforeunload", (event) => {
  if (!state.dirty) {
    return;
  }
  event.preventDefault();
  event.returnValue = "";
});

document.addEventListener("click", handleToolbarClick);
document.addEventListener("keydown", handleKeyboard);
elements.fileInput.addEventListener("change", handleFileSelection);
document.querySelector(".toolbar").addEventListener("mousedown", (event) => {
  if (event.target.closest("button")) {
    event.preventDefault();
  }
});

installEditor();
restoreDraft();
