'use strict';
(() => {
  const directions = [
    {
      id: 'crisp', name: 'Crisp neutral', tag: 'Familiar & composed',
      brief: 'A clear source sidebar, one compact calendar toolbar, and a small event popover. Familiar structure, with less visual noise.',
      tradeoff: '<strong>Best for:</strong> everyday familiarity. A compact popover keeps creation close to the date you selected.',
      tokens: ['#fafafa', '#ffffff', '#e9e9ed', '#333841'], type: 'System sans', spacing: '20px inset · 8px rhythm',
      structure: 'Sidebar + popover', structureNote: 'Creation stays close to the selected date.', mobile: 'The popover becomes a focused event sheet.'
    },
    {
      id: 'soft', name: 'Soft translucent', tag: 'Light & contextual',
      brief: 'A floating navigation surface and an event inspector beside the calendar. The plan stays in view while you add the details.',
      tradeoff: '<strong>Best for:</strong> maintaining context. The inspector takes more width, but avoids interrupting the whole calendar.',
      tokens: ['#eef2f4', '#f8fafb', '#cbd7df', '#416280'], type: 'System sans', spacing: '24px inset · 8px rhythm',
      structure: 'Floating sidebar + inspector', structureNote: 'The calendar remains beside the editor.', mobile: 'The inspector becomes a bottom sheet, with the date still visible.'
    },
    {
      id: 'compact', name: 'Compact monochrome', tag: 'Direct & efficient',
      brief: 'A narrow navigation rail, a denser working view, and an inline event editor. Quick task capture stays one small action away.',
      tradeoff: '<strong>Best for:</strong> frequent capture. Denser information means less browsing, with fewer cues for first-time users.',
      tokens: ['#ffffff', '#f3f3f4', '#d9d9dd', '#303136'], type: 'System sans', spacing: '16px inset · 4px rhythm',
      structure: 'Narrow rail + inline editor', structureNote: 'A denser workspace for frequent capture.', mobile: 'The inline editor becomes a full-width, keyboard-friendly form.'
    }
  ];
  const grid = document.getElementById('comparison-grid');
  const storageKey = 'eventli-design-studio-feedback-v1';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { saved = {}; }
  const state = { screen: 'calendar', fidelity: 'polished', notes: saved.notes || {}, shortlist: Array.isArray(saved.shortlist) ? saved.shortlist : [] };
  let saveTimer;
  const safe = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = (id, screen, preview = false) => `${id}.html?screen=${screen}${preview ? '&preview=1' : ''}`;
  function wireframe(direction, screen) {
    const navCount = direction === 'compact' ? 4 : 5;
    const sidebar = `<aside class="wf-sidebar"><span class="wf-mark"></span>${Array.from({ length: navCount }, () => '<span class="wf-nav-line"></span>').join('')}<span class="wf-group"></span></aside>`;
    const calendar = `<div class="wf-calendar">${Array.from({ length: direction === 'compact' ? 25 : 35 }, (_, i) => `<div class="wf-cell">${(i % 31) + 1}${[6, 12, 19, 23].includes(i) ? '<div class="wf-event"></div>' : ''}</div>`).join('')}</div>`;
    const tasks = '<div class="wf-tasks"><div class="wf-field">Quick task entry</div>' + ['Christmas preparations', 'Book the restaurant', 'Confirm who is coming', 'Weekend plans', 'Go for a hike'].map(t => `<div class="wf-task">${t}</div>`).join('') + '</div>';
    const editor = `<section class="wf-editor"><div class="wf-editor-title">New event</div><div class="wf-field">Event name</div><div class="wf-field-row"><div class="wf-field">Date</div><div class="wf-field">Time</div></div><div class="wf-field">Calendar / people</div><div class="wf-field">More options +</div><div class="wf-footer"><span class="wf-button">Cancel</span><span class="wf-button">Create event</span></div></section>`;
    return `<div class="wireframe-inner wf-${direction}"><div class="wf-shell">${sidebar}<main class="wf-canvas"><div class="wf-toolbar"><span class="wf-title">${screen === 'tasks' ? 'Tasks' : 'December 2026'}</span><span class="wf-control">Today</span><span class="wf-control">New event</span></div>${screen === 'tasks' ? tasks : calendar}${screen === 'event' ? editor : ''}</main></div></div>`;
  }
  grid.innerHTML = directions.map(d => `<article class="direction" id="direction-${d.id}" aria-labelledby="name-${d.id}">
    <header class="direction-header"><div class="direction-topline"><h2 class="direction-name" id="name-${d.id}">${d.name}</h2><span class="direction-tag">${d.tag}</span></div><p class="direction-brief">${d.brief}</p><a class="open-artifact" href="${url(d.id, state.screen)}" target="_blank" rel="noopener">Open interactive direction <span aria-hidden="true">↗</span></a></header>
    <div class="desktop-stage"><div class="scaled-frame desktop-frame"><iframe src="${url(d.id, state.screen, true)}" title="${d.name} desktop calendar prototype" loading="eager"></iframe><div class="wireframe" hidden aria-label="${d.name} layout wireframe">${wireframe(d.id, state.screen)}</div></div><p class="wireframe-label" hidden>Structure only · compare placement, grouping, and hierarchy</p></div>
    <div class="structure-summary"><div class="mini-wireframe" aria-label="${d.name} event creation layout">${wireframe(d.id, 'event')}</div><div class="structure-text"><span>Creation layout</span><strong>${d.structure}</strong><p>${d.structureNote}</p></div></div>
    <div class="direction-meta"><div class="design-tokens"><span class="swatches" aria-label="${d.name} material palette">${d.tokens.map(c => `<span class="swatch" style="background:${c}"></span>`).join('')}</span><span>${d.type}</span><span class="token-separator">/</span><span>${d.spacing}</span></div><p class="tradeoff">${d.tradeoff}</p>
    <details class="mobile-section" open><summary>Mobile · New event</summary><p class="mobile-caption">${d.mobile}</p><div class="mobile-frame"><iframe src="${url(d.id, 'event', true)}" title="${d.name} mobile event creation prototype" loading="lazy"></iframe></div></details>
    <div class="feedback"><label class="feedback-label" for="notes-${d.id}"><span>What would you keep or change?</span><span class="save-state" id="save-${d.id}">${state.notes[d.id] ? 'Saved locally' : ''}</span></label><textarea id="notes-${d.id}" data-notes="${d.id}" placeholder="Spacing, hierarchy, navigation, event creation…">${safe(state.notes[d.id])}</textarea><button type="button" class="shortlist-button" data-shortlist="${d.id}" aria-pressed="false">Shortlist this direction</button></div></div>
  </article>`).join('');
  function scaleFrames() {
    document.querySelectorAll('.desktop-frame').forEach(stage => {
      const ratio = stage.clientWidth / 1000;
      stage.querySelector('iframe').style.transform = `scale(${ratio})`;
      stage.querySelector('.wireframe-inner').style.transform = `scale(${ratio})`;
    });
    document.querySelectorAll('.mini-wireframe').forEach(stage => { stage.querySelector('.wireframe-inner').style.transform = `scale(${stage.clientWidth / 1000})`; });
    document.querySelectorAll('.mobile-frame').forEach(stage => {
      if (stage.clientWidth) stage.querySelector('iframe').style.transform = `scale(${stage.clientWidth / 390})`;
    });
  }
  const resizeObserver = new ResizeObserver(scaleFrames);
  document.querySelectorAll('.scaled-frame,.mobile-frame,.mini-wireframe').forEach(frame => resizeObserver.observe(frame));
  document.querySelectorAll('.mobile-section').forEach(details => details.addEventListener('toggle', scaleFrames));
  function persist() { try { localStorage.setItem(storageKey, JSON.stringify({ notes: state.notes, shortlist: state.shortlist })); } catch { /* Private browsing can disable persistence. */ } }
  function renderShortlist() {
    directions.forEach(d => {
      const selected = state.shortlist.includes(d.id);
      document.getElementById(`direction-${d.id}`).classList.toggle('is-shortlisted', selected);
      const button = document.querySelector(`[data-shortlist="${d.id}"]`);
      button.setAttribute('aria-pressed', String(selected));
      button.textContent = selected ? '✓ Shortlisted' : 'Shortlist this direction';
    });
    const selected = directions.filter(d => state.shortlist.includes(d.id));
    document.getElementById('decision-title').textContent = selected.length ? selected.map(d => d.name).join(' · ') : 'Nothing selected yet';
    document.getElementById('decision-description').textContent = selected.length ? 'Your selection is saved locally. We can combine the strongest parts in the next round.' : 'Mark a direction, then note what to keep and what to change.';
    document.getElementById('clear-shortlist').hidden = !selected.length;
  }
  function setScreen(screen) {
    state.screen = screen;
    document.querySelectorAll('[data-screen]').forEach(button => {
      const selected = button.dataset.screen === screen;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    grid.setAttribute('aria-labelledby', `screen-${screen}`);
    directions.forEach(d => {
      const article = document.getElementById(`direction-${d.id}`);
      const frame = article.querySelector('.desktop-frame iframe');
      frame.src = url(d.id, screen, true);
      frame.title = `${d.name} desktop ${screen === 'event' ? 'event creation' : screen} prototype`;
      article.querySelector('.open-artifact').href = url(d.id, screen);
      article.querySelector('.wireframe').innerHTML = wireframe(d.id, screen);
    });
    scaleFrames();
    document.getElementById('announcement').textContent = `All three directions now show ${screen === 'event' ? 'new event creation' : screen}.`;
  }
  document.querySelectorAll('[data-screen]').forEach(button => {
    button.addEventListener('click', () => setScreen(button.dataset.screen));
    button.addEventListener('keydown', event => {
      const tabs = [...document.querySelectorAll('[data-screen]')];
      const index = tabs.indexOf(event.currentTarget);
      let next;
      if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
      if (event.key === 'ArrowLeft') next = tabs[(index + tabs.length - 1) % tabs.length];
      if (event.key === 'Home') next = tabs[0];
      if (event.key === 'End') next = tabs[tabs.length - 1];
      if (next) { event.preventDefault(); next.focus(); setScreen(next.dataset.screen); }
    });
  });
  document.querySelectorAll('[data-fidelity]').forEach(button => button.addEventListener('click', () => {
    state.fidelity = button.dataset.fidelity;
    document.querySelectorAll('[data-fidelity]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    const wireframes = state.fidelity === 'wireframe';
    document.body.classList.toggle('is-wireframe', wireframes);
    document.querySelectorAll('.wireframe,.wireframe-label').forEach(element => element.hidden = !wireframes);
    document.querySelectorAll('.desktop-frame iframe').forEach(frame => frame.hidden = wireframes);
    scaleFrames();
  }));
  document.querySelectorAll('[data-notes]').forEach(input => input.addEventListener('input', () => {
    state.notes[input.dataset.notes] = input.value;
    document.getElementById(`save-${input.dataset.notes}`).textContent = 'Saving…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { persist(); document.querySelectorAll('[data-notes]').forEach(el => document.getElementById(`save-${el.dataset.notes}`).textContent = state.notes[el.dataset.notes] ? 'Saved locally' : ''); }, 350);
  }));
  document.querySelectorAll('[data-shortlist]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.shortlist;
    state.shortlist = state.shortlist.includes(id) ? state.shortlist.filter(item => item !== id) : [...state.shortlist, id];
    persist(); renderShortlist();
  }));
  document.getElementById('clear-shortlist').addEventListener('click', () => { state.shortlist = []; persist(); renderShortlist(); });
  renderShortlist(); scaleFrames();
})();
