(() => {
  'use strict';
  const COURSE_ID = 'university_chemistry_en';
  const TOTAL_MODULES = 30;
  const STORAGE_PROGRESS = 'university-chemistry-zh-progress-v1';
  const STORAGE_THEME = 'university-chemistry-zh-theme-v1';
  const $ = (selector) => document.querySelector(selector);
  const nav = $('#course-nav');
  const content = $('#lesson-content');
  const context = $('#reader-context');
  const completeButton = $('#complete-button');
  const readerFooter = $('#reader-footer');
  let lessons = [];
  let current = null;
  let completed = new Set();
  let query = '';

  try { completed = new Set(JSON.parse(localStorage.getItem(STORAGE_PROGRESS) || '[]')); } catch (_) {}
  if (localStorage.getItem(STORAGE_THEME) === 'dark') document.documentElement.classList.add('dark');

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`课程数据载入失败：${src}`));
      document.head.appendChild(script);
    });
  }

  function parseArticle(key, html, moduleNo = null, lessonNo = null) {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const article = parsed.querySelector('article') || parsed.body;
    const title = article.querySelector('h1')?.textContent?.trim() || key;
    const text = article.textContent?.replace(/\s+/g, ' ').trim() || title;
    const firstPara = article.querySelector('p');
    let group = '';
    if (firstPara) {
      const strong = firstPara.querySelector('strong');
      if (strong) group = firstPara.textContent.replace(strong.textContent, '').replace(/^\s*[:：]?\s*/, '').trim();
    }
    return {key, html: article.innerHTML, title, text, moduleNo, lessonNo, group};
  }

  function supportLabel(item) {
    const key = item.key.toLowerCase();
    if (key.endsWith(':introduction')) return '课程导读';
    if (key.endsWith(':_index')) return '课程总览';
    if (key.endsWith(':study-path')) return '学习路径';
    if (key.endsWith(':sources')) return '来源与许可';
    return item.title;
  }

  function buildLessons() {
    const chunks = window.LC_CHUNKS?.[COURSE_ID] || {};
    const all = [];
    const support = chunks[31] || {};
    for (const [key, html] of Object.entries(support)) all.push(parseArticle(key, html, null, null));
    for (let n = 1; n <= TOTAL_MODULES; n++) {
      const chunk = chunks[n] || {};
      for (const [key, html] of Object.entries(chunk)) {
        const match = key.match(/:M(\d+)-L(\d+)$/i);
        if (match) all.push(parseArticle(key, html, Number(match[1]), Number(match[2])));
      }
    }
    return all;
  }

  function saveProgress() {
    localStorage.setItem(STORAGE_PROGRESS, JSON.stringify([...completed]));
    updateProgress();
  }

  function updateProgress() {
    const total = lessons.filter(item => item.moduleNo).length || 150;
    const count = completed.size;
    $('#progress-label').textContent = `已完成 ${count} / ${total} 节`;
    $('#progress-bar').style.width = `${Math.min(100, total ? count / total * 100 : 0)}%`;
  }

  function button(item, label, count = '') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nav-item';
    b.dataset.key = item.key;
    b.innerHTML = `<span class="nav-title"></span><span class="nav-count"></span>`;
    b.querySelector('.nav-title').textContent = label;
    b.querySelector('.nav-count').textContent = count;
    if (current?.key === item.key) b.classList.add('active');
    b.addEventListener('click', () => selectLesson(item.key));
    return b;
  }

  function renderNav() {
    nav.replaceChildren();
    const supportItems = lessons.filter(item => !item.moduleNo);
    for (const item of supportItems) {
      nav.appendChild(button(item, supportLabel(item)));
    }
    const lessonItems = lessons.filter(item => item.moduleNo);
    for (let n = 1; n <= TOTAL_MODULES; n++) {
      const rows = lessonItems.filter(item => item.moduleNo === n && (!query || `${item.title} ${item.text} ${item.group}`.toLowerCase().includes(query)));
      if (query && rows.length === 0) continue;
      const group = document.createElement('section');
      group.className = 'module-group';
      if (rows.some(item => item.key === current?.key) || (query && rows.length)) group.classList.add('open');
      const title = rows[0]?.group || `模块 ${n}`;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'module-toggle';
      toggle.innerHTML = `<span class="nav-title"></span><span class="nav-count"></span>`;
      toggle.querySelector('.nav-title').textContent = title;
      toggle.querySelector('.nav-count').textContent = `${String(n).padStart(2,'0')} · ${rows.length || 5}`;
      toggle.addEventListener('click', () => group.classList.toggle('open'));
      group.appendChild(toggle);
      const children = document.createElement('div');
      children.className = 'module-lessons';
      for (const item of rows) {
        const b = button(item, item.title, completed.has(item.key) ? '✓' : '');
        children.appendChild(b);
      }
      group.appendChild(children);
      nav.appendChild(group);
    }
    updateProgress();
  }

  function updateCompleteButton() {
    const done = current && completed.has(current.key);
    completeButton.classList.toggle('done', !!done);
    completeButton.textContent = done ? '✓ 已完成' : '○ 标记为已完成';
  }

  function selectLesson(key, updateHash = true) {
    const item = lessons.find(entry => entry.key === key);
    if (!item) return;
    current = item;
    content.innerHTML = `<article class="lesson-article">${item.html}</article>`;
    context.textContent = item.moduleNo ? `模块 ${String(item.moduleNo).padStart(2,'0')} · 第 ${item.lessonNo} 节` : supportLabel(item);
    completeButton.hidden = !item.moduleNo;
    readerFooter.hidden = !item.moduleNo;
    if (item.moduleNo) {
      const ordered = lessons.filter(entry => entry.moduleNo);
      const index = ordered.findIndex(entry => entry.key === item.key);
      $('#lesson-position').textContent = `${index + 1} / ${ordered.length}`;
      $('#previous-button').disabled = index <= 0;
      $('#next-button').disabled = index >= ordered.length - 1;
    }
    updateCompleteButton();
    renderNav();
    if (updateHash) {
      const url = new URL(location.href);
      url.searchParams.set('lesson', item.key);
      history.replaceState(null, '', url);
    }
  }

  $('#previous-button').addEventListener('click', () => {
    const ordered = lessons.filter(entry => entry.moduleNo);
    const index = ordered.findIndex(entry => entry.key === current?.key);
    if (index > 0) selectLesson(ordered[index - 1].key);
  });
  $('#next-button').addEventListener('click', () => {
    const ordered = lessons.filter(entry => entry.moduleNo);
    const index = ordered.findIndex(entry => entry.key === current?.key);
    if (index >= 0 && index < ordered.length - 1) selectLesson(ordered[index + 1].key);
  });
  completeButton.addEventListener('click', () => {
    if (!current?.moduleNo) return;
    if (completed.has(current.key)) completed.delete(current.key); else completed.add(current.key);
    saveProgress();
    updateCompleteButton();
    renderNav();
  });
  $('#search-input').addEventListener('input', event => {
    query = event.target.value.trim().toLowerCase();
    renderNav();
  });
  $('#theme-toggle').addEventListener('click', () => {
    document.documentElement.classList.toggle('dark');
    localStorage.setItem(STORAGE_THEME, document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  });
  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      $('#search-input').focus();
    }
  });

  async function init() {
    try {
      const sources = ['data/support.js', ...Array.from({length: TOTAL_MODULES}, (_, i) => `data/module-${String(i + 1).padStart(2,'0')}.js`)];
      await Promise.all(sources.map(loadScript));
      lessons = buildLessons();
      const count = lessons.filter(item => item.moduleNo).length;
      if (count !== 150) throw new Error(`课程数量校验失败：找到 ${count} 节课程，预期为 150 节。`);
      renderNav();
      const requested = new URL(location.href).searchParams.get('lesson');
      const defaultItem = lessons.find(item => item.key.toLowerCase().endsWith(':introduction')) || lessons.find(item => item.moduleNo);
      selectLesson(lessons.some(item => item.key === requested) ? requested : defaultItem.key, false);
    } catch (error) {
      nav.innerHTML = '<p class="load-error">课程数据载入失败，请刷新页面后重试。</p>';
      content.innerHTML = `<div class="empty-state"><p>${String(error.message || error)}</p></div>`;
      console.error(error);
    }
  }
  init();
})();
