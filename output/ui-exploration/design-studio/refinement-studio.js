'use strict';
(() => {
  const treatments = [
    {
      id: 'grouped', file: 'compact-grouped.html', name: 'Inset groups', character: 'Quietly grouped',
      description: 'Related properties share a soft inset surface. Slightly rounder controls and calmer task metadata give the compact layout a more native feel.',
      fields: 'Soft grouped rows · inset separators · 9px corners', tasks: 'Comfortable row rhythm · quiet due dates · clear completion',
      feedback: 'Focus gets a defined surface. Validation stays beside the field.', colors: ['#ffffff', '#f5f5f7', '#e6e6e9', '#333438'],
      phone: 'Grouped properties with larger touch targets.'
    },
    {
      id: 'lines', file: 'compact-lines.html', name: 'Fine lines', character: 'Precisely unboxed',
      description: 'Labels and hairlines do the grouping. Flatter controls and a tighter task rhythm keep the same workspace direct, legible, and deliberately spare.',
      fields: 'Unboxed property groups · fine boundaries · 5px corners', tasks: 'Tighter rows · aligned metadata · restrained hover fill',
      feedback: 'Focus sharpens the boundary. Error and disabled states stay distinct.', colors: ['#ffffff', '#fafafa', '#dedee3', '#27292d'],
      phone: 'The same fine structure, with full-size mobile fields.'
    }
  ];
  const grid = document.getElementById('treatment-grid');
  const key = 'eventli-component-refinement-review-v1';
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key) || '{}'); } catch { stored = {}; }
  const state = { screen: 'event', notes: stored.notes || {}, shortlist: Array.isArray(stored.shortlist) ? stored.shortlist : [] };
  const esc = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = (t, screen, preview = false) => `${t.file}?screen=${screen}${preview ? '&preview=1' : ''}`;
  grid.innerHTML = treatments.map(t => `<article class="treatment" id="treatment-${t.id}" aria-labelledby="name-${t.id}">
    <header class="treatment-header"><div class="treatment-topline"><h2 class="treatment-name" id="name-${t.id}">${t.name}</h2><span class="treatment-character">${t.character}</span></div><p class="treatment-description">${t.description}</p><a class="open-treatment" href="${url(t, state.screen)}" target="_blank" rel="noopener">Open treatment at full size ↗</a></header>
    <div class="preview-stage"><div class="desktop-preview"><iframe src="${url(t, state.screen, true)}" title="${t.name} event editor desktop prototype" loading="eager"></iframe></div></div>
    <div class="treatment-notes"><div class="specs"><div><span class="spec-label">Fields</span><div class="material-line" aria-label="${t.name} material palette">${t.colors.map(c => `<i style="background:${c}"></i>`).join('')}</div><p class="spec-text">${t.fields}</p></div><div><span class="spec-label">Task rows</span><p class="spec-text">${t.tasks}</p></div><div><span class="spec-label">Feedback</span><p class="spec-text">${t.feedback}</p></div></div>
    <details class="mobile-section" open><summary>Mobile · event editor</summary><p class="mobile-caption">${t.phone}</p><div class="phone-preview"><iframe src="${url(t, 'event', true)}" title="${t.name} mobile event editor prototype" loading="lazy"></iframe></div></details>
    <div class="feedback"><label for="notes-${t.id}"><span>What feels better? What still feels unfinished?</span><span class="save-note" id="saved-${t.id}">${state.notes[t.id] ? 'Saved locally' : ''}</span></label><textarea id="notes-${t.id}" data-notes="${t.id}" placeholder="Fields, row spacing, checkboxes, buttons, focus states…">${esc(state.notes[t.id])}</textarea><button type="button" data-shortlist="${t.id}" class="choose-treatment" aria-pressed="false">Shortlist this treatment</button></div></div>
  </article>`).join('');
  function scale() {
    document.querySelectorAll('.desktop-preview').forEach(stage => { stage.querySelector('iframe').style.transform = `scale(${stage.clientWidth / 1100})`; });
    document.querySelectorAll('.phone-preview').forEach(stage => { if (stage.clientWidth) stage.querySelector('iframe').style.transform = `scale(${stage.clientWidth / 390})`; });
  }
  const observer = new ResizeObserver(scale);
  document.querySelectorAll('.desktop-preview,.phone-preview').forEach(stage => observer.observe(stage));
  document.querySelectorAll('.mobile-section').forEach(details => details.addEventListener('toggle', scale));
  function persist() { try { localStorage.setItem(key, JSON.stringify({ notes: state.notes, shortlist: state.shortlist })); } catch { /* Storage can be disabled in private browsing. */ } }
  function setScreen(screen) {
    state.screen = screen;
    document.querySelectorAll('[data-screen]').forEach(button => { const selected = button.dataset.screen === screen; button.setAttribute('aria-selected', String(selected)); button.tabIndex = selected ? 0 : -1; });
    grid.setAttribute('aria-labelledby', `tab-${screen}`);
    treatments.forEach(t => { const article = document.getElementById(`treatment-${t.id}`); const iframe = article.querySelector('.desktop-preview iframe'); iframe.src = url(t, screen, true); iframe.title = `${t.name} desktop ${screen === 'components' ? 'component states' : screen} prototype`; article.querySelector('.open-treatment').href = url(t, screen); });
    document.getElementById('review-announcement').textContent = `Both treatments now show ${screen === 'event' ? 'the event editor' : screen === 'components' ? 'component states' : screen}.`;
  }
  document.querySelectorAll('[data-screen]').forEach(button => {
    button.addEventListener('click', () => setScreen(button.dataset.screen));
    button.addEventListener('keydown', event => { const tabs = [...document.querySelectorAll('[data-screen]')]; const i = tabs.indexOf(button); let next; if (event.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length]; if (event.key === 'ArrowLeft') next = tabs[(i + tabs.length - 1) % tabs.length]; if (event.key === 'Home') next = tabs[0]; if (event.key === 'End') next = tabs[tabs.length - 1]; if (next) { event.preventDefault(); next.focus(); setScreen(next.dataset.screen); } });
  });
  function updateShortlist() {
    treatments.forEach(t => { const selected = state.shortlist.includes(t.id); const article = document.getElementById(`treatment-${t.id}`); article.classList.toggle('is-selected', selected); const button = article.querySelector('[data-shortlist]'); button.setAttribute('aria-pressed', String(selected)); button.textContent = selected ? '✓ Shortlisted' : 'Shortlist this treatment'; });
    const selected = treatments.filter(t => state.shortlist.includes(t.id));
    document.getElementById('selection-title').textContent = selected.length ? selected.map(t => t.name).join(' · ') : 'Neither treatment selected yet';
    document.getElementById('selection-note').textContent = selected.length ? 'Saved locally. We can keep this treatment or combine specific details in the next pass.' : 'Keep a treatment, or note the parts you would combine.';
    document.getElementById('clear-selection').hidden = !selected.length;
  }
  document.querySelectorAll('[data-shortlist]').forEach(button => button.addEventListener('click', () => { const id = button.dataset.shortlist; state.shortlist = state.shortlist.includes(id) ? state.shortlist.filter(x => x !== id) : [...state.shortlist, id]; persist(); updateShortlist(); }));
  document.getElementById('clear-selection').addEventListener('click', () => { state.shortlist = []; persist(); updateShortlist(); });
  const noteTimers = {};
  document.querySelectorAll('[data-notes]').forEach(field => field.addEventListener('input', () => { const id = field.dataset.notes; state.notes[id] = field.value; persist(); document.getElementById(`saved-${id}`).textContent = 'Saving…'; clearTimeout(noteTimers[id]); noteTimers[id] = setTimeout(() => { document.getElementById(`saved-${id}`).textContent = field.value ? 'Saved locally' : ''; }, 300); }));
  updateShortlist(); scale();
})();
