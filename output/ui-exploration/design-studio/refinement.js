'use strict';
(() => {
 const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)];
 const grouped=document.documentElement.dataset.treatment==='grouped';
 function addFieldError(input,message){const label=input.closest('label')||input.parentElement;let error=label.querySelector('.field-error');if(!error){error=document.createElement('span');error.className='field-error';error.id='error-'+Math.random().toString(36).slice(2);label.append(error);}error.textContent=message;error.hidden=false;input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',error.id);input.addEventListener('input',()=>{error.hidden=true;input.removeAttribute('aria-invalid');input.removeAttribute('aria-describedby');},{once:true});}
 function enhanceEditor(editor){
  const f=q('#event-form',editor);
  if(f){
   f.setAttribute('novalidate','');
   const title=q('.title-input',f);title.closest('label').classList.add('title-label');title.placeholder='What’s the plan?';
   const when=document.createElement('div');when.className='when-group';const two=q('.two',f);two.before(when);when.append(two);
   const end=qa(':scope > details',f)[0];if(end){end.classList.add('end-options');when.append(end);}
   const calendar=q('select[name=calendar]',f).closest('label');calendar.classList.add('calendar-property');when.append(calendar);
   const visibility=q('#visibility',f);when.append(visibility);
   qa('summary',f).forEach(summary=>{const chevron=document.createElement('span');chevron.className='detail-chevron';chevron.setAttribute('aria-hidden','true');chevron.innerHTML='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 4 4-4 4"/></svg>';summary.append(chevron);});
   qa('.sub-options > details',f).forEach(d=>{d.addEventListener('toggle',()=>{const summary=q('summary',d);summary?.setAttribute('aria-expanded',String(d.open));});});
   q('button[type=submit]',f).textContent='Create event';
   const shortcut=q('.key',f);if(shortcut)shortcut.innerHTML='<kbd>⌘</kbd><kbd>↵</kbd>';
  }
  const form=q('.editor-form',editor);if(form&&!q('.refine-scroll',form)){const foot=q(':scope > .foot',form);const body=document.createElement('div');body.className='refine-scroll';[...form.children].forEach(el=>{if(el!==foot)body.append(el);});form.prepend(body);}
 }
 function enhanceContent(content){
  qa('input[data-task],input[data-shopping]',content).forEach(input=>{if(input.parentElement.classList.contains('checkbox-target'))return;const target=document.createElement('label');target.className='checkbox-target';input.before(target);target.append(input);});
  qa('.quick-task',content).forEach(form=>{const input=q('input',form);if(input.dataset.refined)return;input.dataset.refined='true';input.addEventListener('input',()=>{const message=q('.quick-error',form);if(message)message.remove();input.removeAttribute('aria-invalid');});});
 }
 function taskError(form,message){let error=q('.quick-error',form);if(!error){error=document.createElement('span');error.className='quick-error';error.setAttribute('role','alert');form.append(error);}error.textContent=message;const input=q('input',form);input.setAttribute('aria-invalid','true');input.focus();}
 function validateEvent(form){
  qa('.field-error',form).forEach(n=>n.hidden=true);qa('[aria-invalid]',form).forEach(n=>n.removeAttribute('aria-invalid'));
  const title=q('[name=title]',form),date=q('[name=date]',form),time=q('[name=time]',form),end=q('[name=end]',form),allDay=q('[name=allDay]',form).checked;
  let first=null;const fail=(input,message)=>{addFieldError(input,message);first=first||input;input.closest('details')?.setAttribute('open','');};
  if(!title.value.trim())fail(title,'Give the event a name.');
  if(!date.value)fail(date,'Choose a date.');
  if(!allDay&&time.value&&end.value&&end.value<=time.value)fail(end,'End time must be later than start time.');
  qa('.gift-row',form).forEach(row=>{const name=q('.gift-name',row),link=q('.gift-link',row);if(!name.value.trim())fail(name,'Give this gift a name.');if(link.value.trim()){let valid=false;try{const url=new URL(link.value.trim());valid=['http:','https:'].includes(url.protocol)&&Boolean(url.hostname);}catch{}if(!valid)fail(link,'Use a complete http:// or https:// link.');}});
  qa('input[maxlength]',form).forEach(input=>{if(input.value.length>Number(input.maxLength))fail(input,`Use ${input.maxLength} characters or fewer.`);});
  if(first){first.focus();return false;}return true;
 }
 function renderStates(content){
  content.innerHTML=`<div class="component-lab"><header class="lab-heading"><h2>${grouped?'Inset groups':'Fine lines'}</h2><p>The same controls, considered in every state.</p></header><div class="lab-grid"><section class="lab-section"><h3>Fields</h3><div class="lab-fields"><label>Default<input placeholder="Event name" autocomplete="off"></label><label>Focus appearance<input class="focus-example" value="Christmas dinner" aria-describedby="focus-hint"><span class="field-hint" id="focus-hint">Focus treatment shown for comparison. Click to type.</span></label><label>Validation<input value="" placeholder="Event name" aria-invalid="true" aria-describedby="state-error"><span class="field-error" id="state-error">Give the event a name.</span></label><label>Disabled<input value="Family calendar" disabled></label></div></section><section class="lab-section"><h3>Actions</h3><div class="lab-actions"><button class="primary lab-save">Create event</button><button class="secondary">Cancel</button><button class="primary" disabled>Saving…</button></div><p class="field-hint">The first action simulates a short save.</p><h3 style="margin-top:28px">Selection</h3><div class="lab-checks"><label class="lab-check"><span class="checkbox-target"><input type="checkbox"></span>Invite Alex</label><label class="lab-check"><span class="checkbox-target"><input type="checkbox" checked></span>Invite Sam</label><label class="lab-check muted"><span class="checkbox-target"><input type="checkbox" disabled></span>Invitation unavailable</label></div><h3 style="margin-top:28px">Choice</h3><div class="segmented lab-choices" aria-label="Calendar preview"><button aria-pressed="true">Month</button><button aria-pressed="false">Week</button></div></section></div><section class="lab-section task-state-section"><h3>Task rows</h3><div class="task-item"><label class="checkbox-target"><input type="checkbox" aria-label="Complete long sample task"></label><span class="grow">Confirm dinner plans with everyone before the holiday weekend</span><span class="due">20 Dec</span><span class="assigned">You</span></div><div class="task-item done"><label class="checkbox-target"><input type="checkbox" checked aria-label="Complete chosen date"></label><span class="grow">Choose a date</span><span class="assigned">Alex</span></div><form class="lab-quick quick-task"><input name="title" required placeholder="Add a task, press Enter" aria-label="Add sample task" autocomplete="off"><button type="submit" class="quiet">Add</button></form></section><p class="lab-status" role="status" aria-live="polite"></p></div>`;
  const status=q('.lab-status',content);q('.lab-save',content).onclick=e=>{const b=e.currentTarget;b.disabled=true;b.textContent='Saving…';setTimeout(()=>{b.disabled=false;b.textContent='Create event';status.textContent='Sample saved. No calendar data was changed.';},650);};
  qa('.lab-choices button',content).forEach(b=>b.onclick=()=>qa('.lab-choices button',content).forEach(n=>n.setAttribute('aria-pressed',String(n===b))));
  q('.lab-quick',content).onsubmit=e=>{e.preventDefault();const input=q('input',e.target),value=input.value.trim();if(!value){taskError(e.target,'Give the task a name.');return;}status.textContent=`“${value}” added to the sample.`;input.value='';input.focus();};
  qa('input[type=checkbox]',content).forEach(input=>input.onchange=()=>{input.closest('.task-item')?.classList.toggle('done',input.checked);});
 }
 window.EventliRefine={enhanceEditor,enhanceContent,validateEvent,taskError,renderStates,validateName(input,message){if(input.value.trim())return true;addFieldError(input,message);input.focus();return false;}};
})();
