(() => {
  "use strict";

  const STORAGE_KEY = "keji.course-notes.v1";
  const CHANNEL_NAME = "keji-notes-room";
  const CLIENT_ID = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const COURSE_COLORS = ["#c6ee6c", "#ffbe73", "#a9d9ff", "#d4bdff", "#ffadad", "#80d8c6"];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const newId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  const elements = {
    workspace: $(".workspace"),
    sidebar: $("#sidebar"),
    mobileScrim: $("#mobileScrim"),
    mobileMenu: $("#mobileMenu"),
    mobileClose: $("#mobileClose"),
    globalSearch: $("#globalSearch"),
    courseList: $("#courseList"),
    viewTitle: $("#viewTitle"),
    viewMeta: $("#viewMeta"),
    listHint: $("#listHint"),
    noteList: $("#noteList"),
    newNoteButton: $("#newNoteButton"),
    emptyNewNoteButton: $("#emptyNewNoteButton"),
    addCourseButton: $("#addCourseButton"),
    emptyEditor: $("#emptyEditor"),
    editorView: $("#editorView"),
    editorCourseDot: $("#editorCourseDot"),
    editorCourseName: $("#editorCourseName"),
    saveState: $("#saveState"),
    saveStateText: $("#saveStateText"),
    noteTitle: $("#noteTitle"),
    noteContent: $("#noteContent"),
    courseSelect: $("#courseSelect"),
    tagsInput: $("#tagsInput"),
    updatedLabel: $("#updatedLabel"),
    wordCount: $("#wordCount"),
    readTime: $("#readTime"),
    favoriteButton: $("#favoriteButton"),
    archiveButton: $("#archiveButton"),
    deleteButton: $("#deleteButton"),
    backToListButton: $("#backToListButton"),
    exportButton: $("#exportButton"),
    importButton: $("#importButton"),
    importFile: $("#importFile"),
    storageText: $("#storageText"),
    courseDialog: $("#courseDialog"),
    courseForm: $("#courseForm"),
    courseDialogTitle: $("#courseDialogTitle"),
    courseNameInput: $("#courseNameInput"),
    courseColors: $("#courseColors"),
    deleteCourseButton: $("#deleteCourseButton"),
    saveCourseButton: $("#saveCourseButton"),
    cancelCourseButton: $("#cancelCourseButton"),
    shortcutsDialog: $("#shortcutsDialog"),
    shortcutTip: $("#shortcutTip"),
    closeShortcuts: $("#closeShortcuts"),
    toastRegion: $("#toastRegion"),
    noteCardTemplate: $("#noteCardTemplate"),
    allCount: $("#allCount"),
    favoriteCount: $("#favoriteCount"),
    archiveCount: $("#archiveCount"),
    toolbar: $(".toolbar")
  };

  let data;
  let saveTimer = null;
  let draftDirty = false;
  let editingCourseId = null;
  let query = "";
  let lastSavedLabel = "";
  let lastRemoteRaw = "";
  let channel = null;

  function createSeedData() {
    const time = Date.now();
    const date = (minutesAgo) => new Date(time - minutesAgo * 60000).toISOString();

    return {
      version: 1,
      courses: [
        { id: "course-data", name: "数据结构", color: "#a9d9ff", updatedAt: date(360) },
        { id: "course-math", name: "高等数学", color: "#ffbe73", updatedAt: date(1600) },
        { id: "course-english", name: "学术英语", color: "#d4bdff", updatedAt: date(3200) }
      ],
      notes: [
        {
          id: "note-welcome",
          courseId: "course-data",
          title: "图与最短路径",
          content: `
            <p>图由<strong>顶点</strong>和<strong>边</strong>组成。按边是否带有方向，可分为有向图与无向图。</p>
            <h2>Dijkstra 算法的关键</h2>
            <p>每次从未确定的顶点中选择距离最小的一个，再用它更新相邻顶点的距离。</p>
            <blockquote>适用条件：所有边权都应为非负数。</blockquote>
            <h3>课堂待办</h3>
            <div class="task-line"><input type="checkbox"><span>完成第 4 章课后习题</span></div>
            <div class="task-line"><input type="checkbox"><span>整理 BFS 与 Dijkstra 的差异</span></div>
          `,
          tags: ["重点", "算法"],
          favorite: true,
          archived: false,
          createdAt: date(380),
          updatedAt: date(18)
        },
        {
          id: "note-math",
          courseId: "course-math",
          title: "定积分：换元与分部积分",
          content: `
            <p>换元时不要忘记同步调整积分上下限；不定积分换元后还需要回代原变量。</p>
            <h2>课堂例题</h2>
            <p>遇到多项式与指数、三角函数相乘时，优先考虑分部积分，并选择合适的 <code>u</code>。</p>
            <p>复习顺序：基本积分表 → 换元法 → 分部积分 → 综合练习。</p>
          `,
          tags: ["公式", "复习"],
          favorite: false,
          archived: false,
          createdAt: date(3400),
          updatedAt: date(170)
        },
        {
          id: "note-writing",
          courseId: "course-english",
          title: "Academic writing：论证结构",
          content: `
            <h2>一段有效论证的三部分</h2>
            <ol>
              <li><strong>Claim：</strong>清楚表达观点。</li>
              <li><strong>Evidence：</strong>用数据、文献或案例提供证据。</li>
              <li><strong>Explanation：</strong>说明证据为什么支持观点。</li>
            </ol>
            <p>避免只堆叠引用，段落最后要回到本段的核心主张。</p>
          `,
          tags: ["写作", "模板"],
          favorite: false,
          archived: false,
          createdAt: date(4200),
          updatedAt: date(780)
        }
      ],
      ui: {
        activeNoteId: "note-welcome",
        view: "all",
        activeCourseId: null,
        sort: "updated"
      },
      updatedAt: new Date(time).toISOString()
    };
  }

  function sanitizeHtml(source) {
    const template = document.createElement("template");
    template.innerHTML = String(source || "");
    const allowed = new Set([
      "DIV", "P", "BR", "H1", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE",
      "STRONG", "B", "EM", "I", "U", "S", "A", "CODE", "PRE", "SPAN",
      "LABEL", "INPUT", "HR"
    ]);

    [...template.content.querySelectorAll("*")].forEach((node) => {
      if (!allowed.has(node.tagName)) {
        node.replaceWith(...node.childNodes);
        return;
      }

      [...node.attributes].forEach((attribute) => {
        const name = attribute.name.toLowerCase();
        const keep = name === "href" || name === "title" || name === "class"
          || (node.tagName === "INPUT" && (name === "type" || name === "checked" || name === "disabled"));
        if (!keep) {
          node.removeAttribute(attribute.name);
        }
      });

      if (node.tagName === "A") {
        const href = node.getAttribute("href") || "";
        if (!/^(https?:|mailto:|#)/i.test(href)) {
          node.removeAttribute("href");
        }
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }

      if (node.tagName === "INPUT") {
        if (node.getAttribute("type") !== "checkbox") {
          node.remove();
        } else {
          node.setAttribute("type", "checkbox");
        }
      }
    });

    return template.innerHTML;
  }

  function normalizeData(raw) {
    const source = raw && typeof raw === "object" ? raw : null;
    if (!source || !Array.isArray(source.courses) || !Array.isArray(source.notes)) {
      throw new Error("备份文件格式不正确");
    }

    const seenCourses = new Set();
    const courses = source.courses
      .filter((course) => course && typeof course === "object")
      .map((course) => {
        let id = String(course.id || newId("course"));
        if (seenCourses.has(id)) id = newId("course");
        seenCourses.add(id);
        return {
          id,
          name: String(course.name || "未命名课程").trim().slice(0, 30) || "未命名课程",
          color: /^#[0-9a-f]{6}$/i.test(course.color || "") ? course.color : COURSE_COLORS[0],
          updatedAt: validDate(course.updatedAt)
        };
      });

    const courseIds = new Set(courses.map((course) => course.id));
    const seenNotes = new Set();
    const notes = source.notes
      .filter((note) => note && typeof note === "object")
      .map((note) => {
        let id = String(note.id || newId("note"));
        if (seenNotes.has(id)) id = newId("note");
        seenNotes.add(id);
        const createdAt = validDate(note.createdAt) || new Date().toISOString();
        return {
          id,
          courseId: courseIds.has(note.courseId) ? note.courseId : "",
          title: String(note.title || "").slice(0, 160),
          content: sanitizeHtml(note.content),
          tags: normalizeTags(note.tags),
          favorite: Boolean(note.favorite),
          archived: Boolean(note.archived),
          createdAt,
          updatedAt: validDate(note.updatedAt) || createdAt
        };
      });

    const uiSource = source.ui && typeof source.ui === "object" ? source.ui : {};
    const validViews = new Set(["all", "favorites", "archived", "course"]);
    const view = validViews.has(uiSource.view) ? uiSource.view : "all";
    const requestedCourseId = courseIds.has(uiSource.activeCourseId) ? uiSource.activeCourseId : null;
    const activeNoteId = notes.some((note) => note.id === uiSource.activeNoteId)
      ? uiSource.activeNoteId
      : notes[0]?.id || null;

    return {
      version: 1,
      courses,
      notes,
      ui: {
        activeNoteId,
        view: view === "course" && !requestedCourseId ? "all" : view,
        activeCourseId: requestedCourseId,
        sort: uiSource.sort === "title" ? "title" : "updated"
      },
      updatedAt: validDate(source.updatedAt)
    };
  }

  function validDate(value) {
    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp) ? null : new Date(timestamp).toISOString();
  }

  function normalizeTags(tags) {
    const source = Array.isArray(tags) ? tags : String(tags || "").split(/[,，]/);
    return [...new Set(source.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 8);
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeData(JSON.parse(raw));
    } catch (error) {
      console.warn("读取本地笔记失败，将使用新数据。", error);
    }

    const seed = createSeedData();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    } catch (error) {
      console.warn("本地存储暂不可用。", error);
    }
    return seed;
  }

  function currentNote() {
    return data.notes.find((note) => note.id === data.ui.activeNoteId) || null;
  }

  function currentCourse(note = currentNote()) {
    return data.courses.find((course) => course.id === note?.courseId) || null;
  }

  function stripHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = sanitizeHtml(html);
    return (template.content.textContent || "").replace(/\s+/g, " ").trim();
  }

  function relativeTime(value) {
    const timestamp = Date.parse(value);
    if (Number.isNaN(timestamp)) return "";
    const diff = Math.max(0, Date.now() - timestamp);
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes} 分钟前`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} 小时前`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} 天前`;
    return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" }).format(timestamp);
  }

  function preciseTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const today = new Date();
    const sameDay = date.toDateString() === today.toDateString();
    const time = new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
    if (sameDay) return `今天 ${time}`;
    return new Intl.DateTimeFormat("zh-CN", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(date);
  }

  function visibleNotes() {
    const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN");
    let notes = data.notes.filter((note) => {
      if (data.ui.view === "archived") return note.archived;
      if (note.archived) return false;
      if (data.ui.view === "favorites") return note.favorite;
      if (data.ui.view === "course") return note.courseId === data.ui.activeCourseId;
      return true;
    });

    if (normalizedQuery) {
      notes = notes.filter((note) => {
        const course = data.courses.find((item) => item.id === note.courseId);
        const searchable = [
          note.title,
          stripHtml(note.content),
          note.tags.join(" "),
          course?.name || ""
        ].join(" ").toLocaleLowerCase("zh-CN");
        return searchable.includes(normalizedQuery);
      });
    }

    return notes.sort((a, b) => {
      if (data.ui.sort === "title") {
        return (a.title || "未命名笔记").localeCompare(b.title || "未命名笔记", "zh-CN");
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });
  }

  function renderCounts() {
    const activeNotes = data.notes.filter((note) => !note.archived);
    elements.allCount.textContent = String(activeNotes.length);
    elements.favoriteCount.textContent = String(activeNotes.filter((note) => note.favorite).length);
    elements.archiveCount.textContent = String(data.notes.filter((note) => note.archived).length);

    $$(".nav-item").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.view === data.ui.view);
    });
  }

  function renderCourseList() {
    elements.courseList.replaceChildren();
    const fragment = document.createDocumentFragment();

    data.courses.forEach((course) => {
      const row = document.createElement("div");
      row.className = "course-item";
      row.dataset.courseId = course.id;
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.classList.toggle("is-active", data.ui.view === "course" && data.ui.activeCourseId === course.id);

      const dot = document.createElement("span");
      dot.className = "course-dot";
      dot.style.setProperty("--course-color", course.color);

      const name = document.createElement("span");
      name.className = "course-name";
      name.textContent = course.name;

      const count = document.createElement("span");
      count.className = "course-count";
      count.textContent = String(data.notes.filter((note) => !note.archived && note.courseId === course.id).length);

      const edit = document.createElement("button");
      edit.className = "course-edit";
      edit.type = "button";
      edit.dataset.editCourse = course.id;
      edit.title = "编辑课程";
      edit.setAttribute("aria-label", `编辑课程 ${course.name}`);
      edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 16-1 4 4-1L19 8l-3-3L5 16Z"/><path d="m14 7 3 3"/></svg>';

      row.append(dot, name, count, edit);
      fragment.append(row);
    });

    elements.courseList.append(fragment);
  }

  function renderViewHeader() {
    let title = "全部笔记";
    let metaPrefix = "";

    if (data.ui.view === "favorites") {
      title = "重点收藏";
      metaPrefix = "收藏 ";
    } else if (data.ui.view === "archived") {
      title = "归档";
      metaPrefix = "归档 ";
    } else if (data.ui.view === "course") {
      const course = data.courses.find((item) => item.id === data.ui.activeCourseId);
      title = course?.name || "课程笔记";
      metaPrefix = `${title} · `;
    }

    const count = visibleNotes().length;
    elements.viewTitle.textContent = title;
    elements.viewMeta.textContent = query.trim()
      ? `在 ${metaPrefix || "全部笔记"} 中找到 ${count} 篇`
      : `${count} 篇笔记`;

    $$("[data-sort]").forEach((button) => {
      button.classList.toggle("is-active", button.dataset.sort === data.ui.sort);
    });

    elements.listHint.textContent = data.ui.sort === "updated" ? "停笔后自动写入" : "按标题排列";
  }

  function renderNoteList() {
    const scrollPosition = elements.noteList.scrollTop;
    elements.noteList.replaceChildren();
    const notes = visibleNotes();

    if (!notes.length) {
      const empty = document.createElement("div");
      empty.className = "list-empty";
      const content = document.createElement("div");
      content.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h14v16H5z"/><path d="M8.5 9h7M8.5 13h5"/></svg>
        <h3></h3>
        <p></p>
      `;
      const heading = $("h3", content);
      const description = $("p", content);

      if (query.trim()) {
        heading.textContent = "没有找到相关笔记";
        description.textContent = "试试更短的关键词，或换一个课程查看。";
      } else if (data.ui.view === "favorites") {
        heading.textContent = "还没有收藏重点";
        description.textContent = "打开一篇笔记，点击上方的星标即可收藏。";
      } else if (data.ui.view === "archived") {
        heading.textContent = "归档区是空的";
        description.textContent = "上完的课程笔记可以在编辑页右上角归档。";
      } else {
        heading.textContent = "这里还没有笔记";
        description.textContent = "新建一篇笔记，记录今天的课堂内容。";
      }

      empty.append(content);
      elements.noteList.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    notes.forEach((note) => {
      const course = data.courses.find((item) => item.id === note.courseId);
      const card = elements.noteCardTemplate.content.firstElementChild.cloneNode(true);
      card.dataset.noteId = note.id;
      card.classList.toggle("is-active", note.id === data.ui.activeNoteId);
      card.classList.toggle("is-favorite", note.favorite);
      card.style.setProperty("--card-color", course?.color || "#c9c5bb");
      card.setAttribute("aria-label", `打开笔记：${note.title || "未命名笔记"}`);

      const dot = $(".course-dot", card);
      dot.style.setProperty("--course-color", course?.color || "#c9c5bb");
      $(".note-course-name", card).textContent = course?.name || "未分课程";
      $(".note-time", card).textContent = relativeTime(note.updatedAt);
      $(".note-card-title", card).textContent = note.title || "未命名笔记";
      $(".note-excerpt", card).textContent = stripHtml(note.content).slice(0, 120) || "空白笔记";

      const tags = $(".note-tags", card);
      note.tags.slice(0, 2).forEach((tag) => {
        const tagElement = document.createElement("span");
        tagElement.className = "note-tag";
        tagElement.textContent = tag;
        tags.append(tagElement);
      });

      fragment.append(card);
    });

    elements.noteList.append(fragment);
    elements.noteList.scrollTop = scrollPosition;
  }

  function renderEditor() {
    const note = currentNote();
    const course = currentCourse(note);

    if (!note) {
      elements.emptyEditor.hidden = false;
      elements.editorView.hidden = true;
      return;
    }

    elements.emptyEditor.hidden = true;
    elements.editorView.hidden = false;
    elements.noteTitle.value = note.title;
    elements.noteContent.innerHTML = sanitizeHtml(note.content);
    elements.tagsInput.value = note.tags.join(", ");
    elements.editorCourseName.textContent = course?.name || "未分课程";
    elements.editorCourseDot.style.setProperty("--course-color", course?.color || "#c9c5bb");

    elements.courseSelect.replaceChildren();
    const unassigned = new Option("未分课程", "");
    elements.courseSelect.add(unassigned);
    data.courses.forEach((item) => {
      elements.courseSelect.add(new Option(item.name, item.id));
    });
    elements.courseSelect.value = course?.id || "";

    elements.favoriteButton.classList.toggle("is-active", note.favorite);
    elements.favoriteButton.title = note.favorite ? "取消收藏" : "收藏为重点";
    elements.favoriteButton.setAttribute("aria-label", note.favorite ? "取消收藏" : "收藏为重点");
    elements.archiveButton.classList.toggle("is-active", note.archived);
    elements.archiveButton.title = note.archived ? "移出归档" : "归档笔记";
    elements.archiveButton.setAttribute("aria-label", note.archived ? "移出归档" : "归档笔记");
    elements.updatedLabel.textContent = `更新于 ${preciseTime(note.updatedAt)}`;

    autoResizeTitle();
    updateTextStats();
    if (lastSavedLabel) {
      setSaveState("saved", lastSavedLabel);
    } else {
      setSaveState("saved", "已自动保存");
    }
  }

  function renderAll() {
    renderCounts();
    renderCourseList();
    renderViewHeader();
    renderNoteList();
    renderEditor();
    updateStorageLabel();
  }

  function refreshListContext() {
    renderCounts();
    renderCourseList();
    renderViewHeader();
    renderNoteList();
    updateStorageLabel();
  }

  function setView(view, courseId = null) {
    flushSave();
    data.ui.view = view;
    data.ui.activeCourseId = view === "course" ? courseId : null;
    refreshListContext();
    persistSnapshot();
    closeSidebar();
  }

  function sortNotes(sort) {
    flushSave();
    data.ui.sort = sort === "title" ? "title" : "updated";
    renderViewHeader();
    renderNoteList();
    persistSnapshot();
  }

  function selectNote(id) {
    if (!data.notes.some((note) => note.id === id)) return;
    if (data.ui.activeNoteId !== id) flushSave();
    data.ui.activeNoteId = id;
    draftDirty = false;
    renderNoteList();
    renderEditor();
    elements.workspace.classList.add("is-editing");
    persistSnapshot();
    closeSidebar();
  }

  function createNote() {
    flushSave();
    if (data.ui.view === "archived" || data.ui.view === "favorites") {
      data.ui.view = "all";
      data.ui.activeCourseId = null;
    }

    const now = new Date().toISOString();
    const note = {
      id: newId("note"),
      courseId: data.ui.view === "course" ? data.ui.activeCourseId : "",
      title: "",
      content: "",
      tags: [],
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now
    };

    data.notes.unshift(note);
    data.ui.activeNoteId = note.id;
    draftDirty = false;
    lastSavedLabel = "";
    renderAll();
    elements.workspace.classList.add("is-editing");
    persistSnapshot();
    closeSidebar();

    requestAnimationFrame(() => {
      elements.noteTitle.focus();
      elements.noteList.scrollTop = 0;
    });
  }

  function autoResizeTitle() {
    elements.noteTitle.style.height = "0px";
    elements.noteTitle.style.height = `${Math.min(160, Math.max(52, elements.noteTitle.scrollHeight))}px`;
  }

  function markDirty() {
    const note = currentNote();
    if (!note) return;
    draftDirty = true;
    const now = new Date().toISOString();
    note.updatedAt = now;
    elements.updatedLabel.textContent = "刚刚更新";
    setSaveState("saving", "正在自动写入…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => commitSave(), 650);
  }

  function syncDraftFields() {
    const note = currentNote();
    if (!note) return;
    note.title = elements.noteTitle.value.slice(0, 160);
    note.content = elements.noteContent.innerHTML;
    note.tags = normalizeTags(elements.tagsInput.value);
    note.courseId = elements.courseSelect.value;
  }

  function commitSave(showToast = false) {
    if (!draftDirty || !currentNote()) {
      setSaveState("saved", lastSavedLabel || "已自动保存");
      return;
    }

    clearTimeout(saveTimer);
    saveTimer = null;
    syncDraftFields();
    const note = currentNote();
    note.updatedAt = new Date().toISOString();
    draftDirty = false;
    const saved = persistSnapshot();

    if (saved) {
      const time = new Intl.DateTimeFormat("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(new Date());
      lastSavedLabel = `已保存 ${time}`;
      setSaveState("saved", lastSavedLabel);
      elements.updatedLabel.textContent = `更新于 ${preciseTime(note.updatedAt)}`;
      refreshListContext();
      if (showToast) showToast("笔记已写入本机");
    } else {
      setSaveState("error", "保存失败，请导出备份");
    }
  }

  function flushSave() {
    if (draftDirty) commitSave();
  }

  function setSaveState(state, message) {
    elements.saveState.dataset.state = state;
    elements.saveStateText.textContent = message;
  }

  function updateTextStats() {
    const text = stripHtml(elements.noteContent.innerHTML);
    const count = text.replace(/\s/g, "").length;
    elements.wordCount.textContent = `${count.toLocaleString("zh-CN")} 字`;
    elements.readTime.textContent = `约 ${Math.max(1, Math.ceil(count / 350))} 分钟阅读`;
  }

  function updateStorageLabel() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || "";
      const bytes = new Blob([raw]).size;
      const size = bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
      elements.storageText.textContent = `${data.notes.length} 篇 · 占用 ${size}`;
    } catch {
      elements.storageText.textContent = `${data.notes.length} 篇 · 浏览器本地`;
    }
  }

  function persistSnapshot(broadcast = true) {
    data.ui.activeNoteId = currentNote()?.id || null;
    data.updatedAt = new Date().toISOString();
    let raw;

    try {
      raw = JSON.stringify(data);
      localStorage.setItem(STORAGE_KEY, raw);
      updateStorageLabel();
    } catch (error) {
      console.error("写入本地笔记失败。", error);
      return false;
    }

    if (broadcast && channel) {
      channel.postMessage({ source: CLIENT_ID, raw });
    }
    return true;
  }

  function handleExternalRaw(raw) {
    if (!raw || raw === lastRemoteRaw) return;
    lastRemoteRaw = raw;

    try {
      const incoming = normalizeData(JSON.parse(raw));

      if (!draftDirty) {
        const keepActive = data.ui.activeNoteId;
        const keepView = data.ui.view;
        const keepCourse = data.ui.activeCourseId;
        const keepSort = data.ui.sort;
        data = incoming;
        data.ui.activeNoteId = data.notes.some((note) => note.id === keepActive)
          ? keepActive
          : incoming.ui.activeNoteId;
        data.ui.view = keepView;
        data.ui.activeCourseId = keepCourse;
        data.ui.sort = keepSort;
        renderAll();
        showToast("已同步另一个窗口中的修改");
        return;
      }

      mergeExternalChanges(incoming);
      refreshListContext();
    } catch (error) {
      console.warn("忽略无法识别的同步数据。", error);
    }
  }

  function mergeExternalChanges(incoming) {
    const activeId = data.ui.activeNoteId;
    const courses = new Map(data.courses.map((course) => [course.id, course]));

    incoming.courses.forEach((course) => {
      const local = courses.get(course.id);
      if (!local || Date.parse(course.updatedAt || 0) > Date.parse(local.updatedAt || 0)) {
        courses.set(course.id, course);
      }
    });
    data.courses = [...courses.values()];

    const notes = new Map(data.notes.map((note) => [note.id, note]));
    incoming.notes.forEach((note) => {
      if (note.id === activeId) return;
      const local = notes.get(note.id);
      if (!local || Date.parse(note.updatedAt) > Date.parse(local.updatedAt)) {
        notes.set(note.id, note);
      }
    });
    data.notes = [...notes.values()];
  }

  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    elements.toastRegion.append(toast);
    setTimeout(() => {
      toast.classList.add("is-leaving");
      setTimeout(() => toast.remove(), 230);
    }, 2400);
  }

  function openCourseDialog(courseId = null) {
    editingCourseId = courseId;
    const course = data.courses.find((item) => item.id === courseId);
    elements.courseDialogTitle.textContent = course ? "编辑课程" : "添加一门课程";
    elements.courseNameInput.value = course?.name || "";
    elements.saveCourseButton.textContent = course ? "保存修改" : "添加课程";
    elements.deleteCourseButton.hidden = !course;

    const color = course?.color || COURSE_COLORS[data.courses.length % COURSE_COLORS.length];
    const colorInput = $(`input[name="courseColor"][value="${color}"]`, elements.courseColors);
    if (colorInput) colorInput.checked = true;
    else $('input[name="courseColor"]', elements.courseColors).checked = true;

    elements.courseDialog.showModal();
    requestAnimationFrame(() => elements.courseNameInput.focus());
  }

  function saveCourseFromDialog() {
    flushSave();
    const name = elements.courseNameInput.value.trim().slice(0, 30);
    if (!name) {
      elements.courseNameInput.focus();
      return;
    }

    const color = $('input[name="courseColor"]:checked', elements.courseColors)?.value || COURSE_COLORS[0];
    const now = new Date().toISOString();

    if (editingCourseId) {
      const course = data.courses.find((item) => item.id === editingCourseId);
      if (course) {
        course.name = name;
        course.color = color;
        course.updatedAt = now;
      }
      showToast("课程信息已更新");
    } else {
      const course = { id: newId("course"), name, color, updatedAt: now };
      data.courses.push(course);
      if (data.ui.view === "course") {
        data.ui.activeCourseId = course.id;
      }
      showToast("课程已添加");
    }

    elements.courseDialog.close();
    persistSnapshot();
    renderAll();
    editingCourseId = null;
  }

  function deleteCourse() {
    flushSave();
    if (!editingCourseId) return;
    const course = data.courses.find((item) => item.id === editingCourseId);
    if (!course) return;
    const noteCount = data.notes.filter((note) => note.courseId === course.id).length;
    const message = noteCount
      ? `删除“${course.name}”后，其中 ${noteCount} 篇笔记会移到“未分课程”。仍要删除吗？`
      : `确定删除课程“${course.name}”吗？`;
    if (!window.confirm(message)) return;

    data.notes.forEach((note) => {
      if (note.courseId === course.id) note.courseId = "";
    });
    data.courses = data.courses.filter((item) => item.id !== course.id);
    if (data.ui.view === "course" && data.ui.activeCourseId === course.id) {
      data.ui.view = "all";
      data.ui.activeCourseId = null;
    }

    elements.courseDialog.close();
    editingCourseId = null;
    persistSnapshot();
    renderAll();
    showToast("课程已删除，笔记已移到未分课程");
  }

  function toggleFavorite() {
    flushSave();
    const note = currentNote();
    if (!note) return;
    note.favorite = !note.favorite;
    note.updatedAt = new Date().toISOString();
    draftDirty = false;
    persistSnapshot();
    renderAll();
    showToast(note.favorite ? "已加入重点收藏" : "已取消收藏");
  }

  function toggleArchive() {
    flushSave();
    const note = currentNote();
    if (!note) return;
    note.archived = !note.archived;
    note.updatedAt = new Date().toISOString();
    draftDirty = false;
    persistSnapshot();
    renderAll();
    showToast(note.archived ? "笔记已归档" : "笔记已移出归档");
    if (note.archived && window.innerWidth <= 760) {
      elements.workspace.classList.remove("is-editing");
    }
  }

  function deleteCurrentNote() {
    const note = currentNote();
    if (!note) return;
    if (!window.confirm(`确定删除“${note.title || "未命名笔记"}”吗？这个操作无法撤销。`)) return;

    clearTimeout(saveTimer);
    draftDirty = false;
    data.notes = data.notes.filter((item) => item.id !== note.id);
    const next = visibleNotes().find((item) => item.id !== note.id);
    data.ui.activeNoteId = next?.id || data.notes.find((item) => !item.archived)?.id || data.notes[0]?.id || null;
    persistSnapshot();
    renderAll();
    elements.workspace.classList.remove("is-editing");
    showToast("笔记已删除");
  }

  function exportBackup() {
    flushSave();
    const backup = {
      ...data,
      exportedAt: new Date().toISOString(),
      app: "课记"
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "");
    anchor.href = url;
    anchor.download = `课记备份-${stamp}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("备份文件已导出");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        flushSave();
        const imported = normalizeData(JSON.parse(String(reader.result)));
        mergeImportedData(imported);
        persistSnapshot();
        renderAll();
        showToast(`已导入 ${imported.notes.length} 篇笔记`);
      } catch (error) {
        console.error("导入失败。", error);
        showToast("导入失败：文件不是有效的课记备份");
      } finally {
        elements.importFile.value = "";
      }
    };
    reader.onerror = () => showToast("无法读取这个文件");
    reader.readAsText(file, "utf-8");
  }

  function mergeImportedData(imported) {
    const courses = new Map(data.courses.map((course) => [course.id, course]));
    imported.courses.forEach((course) => {
      const local = courses.get(course.id);
      if (!local || Date.parse(course.updatedAt || 0) >= Date.parse(local.updatedAt || 0)) {
        courses.set(course.id, course);
      }
    });

    const notes = new Map(data.notes.map((note) => [note.id, note]));
    imported.notes.forEach((note) => {
      const local = notes.get(note.id);
      if (!local || Date.parse(note.updatedAt) >= Date.parse(local.updatedAt)) {
        notes.set(note.id, note);
      }
    });

    data.courses = [...courses.values()];
    data.notes = [...notes.values()];
    data.ui.activeNoteId = data.notes.some((note) => note.id === data.ui.activeNoteId)
      ? data.ui.activeNoteId
      : data.notes[0]?.id || null;
  }

  function applyFormat(command, value = null) {
    elements.noteContent.focus();
    document.execCommand(command, false, value);
    elements.noteContent.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function insertChecklist() {
    const note = currentNote();
    if (!note) return;
    elements.noteContent.focus();
    document.execCommand(
      "insertHTML",
      false,
      '<div class="task-line"><input type="checkbox"><span>待办事项</span></div><p><br></p>'
    );
    elements.noteContent.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function closeSidebar() {
    document.body.classList.remove("sidebar-open");
  }

  function openSidebar() {
    document.body.classList.add("sidebar-open");
  }

  function bindEvents() {
    $$(".nav-item").forEach((button) => {
      button.addEventListener("click", () => setView(button.dataset.view));
    });

    elements.courseList.addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-edit-course]");
      if (editButton) {
        event.stopPropagation();
        openCourseDialog(editButton.dataset.editCourse);
        return;
      }
      const row = event.target.closest("[data-course-id]");
      if (row) setView("course", row.dataset.courseId);
    });

    elements.courseList.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      if (event.target.closest("[data-edit-course]")) return;
      const row = event.target.closest("[data-course-id]");
      if (row) {
        event.preventDefault();
        setView("course", row.dataset.courseId);
      }
    });

    elements.globalSearch.addEventListener("input", () => {
      query = elements.globalSearch.value;
      renderViewHeader();
      renderNoteList();
    });

    elements.noteList.addEventListener("click", (event) => {
      const card = event.target.closest("[data-note-id]");
      if (card) selectNote(card.dataset.noteId);
    });

    elements.noteList.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const card = event.target.closest("[data-note-id]");
      if (card) {
        event.preventDefault();
        selectNote(card.dataset.noteId);
      }
    });

    $$("[data-sort]").forEach((button) => {
      button.addEventListener("click", () => sortNotes(button.dataset.sort));
    });

    elements.newNoteButton.addEventListener("click", createNote);
    elements.emptyNewNoteButton.addEventListener("click", createNote);
    elements.addCourseButton.addEventListener("click", () => openCourseDialog());
    elements.courseForm.addEventListener("submit", (event) => {
      event.preventDefault();
      saveCourseFromDialog();
    });
    elements.cancelCourseButton.addEventListener("click", () => {
      elements.courseDialog.close();
      editingCourseId = null;
    });
    elements.deleteCourseButton.addEventListener("click", deleteCourse);

    elements.mobileMenu.addEventListener("click", openSidebar);
    elements.mobileClose.addEventListener("click", closeSidebar);
    elements.mobileScrim.addEventListener("click", closeSidebar);

    elements.noteTitle.addEventListener("input", () => {
      autoResizeTitle();
      markDirty();
    });

    elements.noteContent.addEventListener("input", () => {
      updateTextStats();
      markDirty();
    });

    elements.tagsInput.addEventListener("input", markDirty);
    elements.courseSelect.addEventListener("change", () => {
      const course = data.courses.find((item) => item.id === elements.courseSelect.value);
      elements.editorCourseName.textContent = course?.name || "未分课程";
      elements.editorCourseDot.style.setProperty("--course-color", course?.color || "#c9c5bb");
      markDirty();
    });

    elements.noteContent.addEventListener("paste", (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData("text/plain") || "";
      document.execCommand("insertText", false, text);
    });

    elements.noteContent.addEventListener("drop", (event) => {
      const text = event.dataTransfer?.getData("text/plain");
      if (!text) return;
      event.preventDefault();
      document.execCommand("insertText", false, text);
    });

    elements.noteContent.addEventListener("click", (event) => {
      if (event.target.matches('input[type="checkbox"]')) {
        setTimeout(() => markDirty(), 0);
      }
    });

    elements.toolbar.addEventListener("mousedown", (event) => {
      if (event.target.closest("button")) event.preventDefault();
    });

    elements.toolbar.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.command) {
        applyFormat(button.dataset.command);
      } else if (button.dataset.block) {
        applyFormat("formatBlock", button.dataset.block);
      } else if (button.dataset.highlight) {
        applyFormat("hiliteColor", "#f4e584");
      } else if (button.dataset.action === "checklist") {
        insertChecklist();
      }
    });

    elements.favoriteButton.addEventListener("click", toggleFavorite);
    elements.archiveButton.addEventListener("click", toggleArchive);
    elements.deleteButton.addEventListener("click", deleteCurrentNote);
    elements.backToListButton.addEventListener("click", () => {
      flushSave();
      elements.workspace.classList.remove("is-editing");
    });

    elements.exportButton.addEventListener("click", exportBackup);
    elements.importButton.addEventListener("click", () => elements.importFile.click());
    elements.importFile.addEventListener("change", () => importBackup(elements.importFile.files?.[0]));

    elements.shortcutTip.addEventListener("click", () => elements.shortcutsDialog.showModal());
    elements.closeShortcuts.addEventListener("click", () => elements.shortcutsDialog.close());

    elements.courseDialog.addEventListener("close", () => {
      editingCourseId = null;
    });

    window.addEventListener("keydown", (event) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;

      if (event.key.toLocaleLowerCase() === "s") {
        event.preventDefault();
        flushSave();
        showToast("当前内容已保存");
      } else if (event.key.toLocaleLowerCase() === "n") {
        event.preventDefault();
        createNote();
      } else if (event.key.toLocaleLowerCase() === "k") {
        event.preventDefault();
        if (window.innerWidth <= 980) openSidebar();
        elements.globalSearch.focus();
        elements.globalSearch.select();
      }
    });

    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY && event.newValue) handleExternalRaw(event.newValue);
    });

    window.addEventListener("beforeunload", flushSave);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushSave();
    });
  }

  function initialize() {
    data = loadData();
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.addEventListener("message", (event) => {
        if (event.data?.source === CLIENT_ID) return;
        handleExternalRaw(event.data?.raw);
      });
    }
    bindEvents();
    renderAll();

    if (data.notes.length) {
      lastSavedLabel = "";
    }
    document.documentElement.dataset.ready = "true";
  }

  initialize();
})();
