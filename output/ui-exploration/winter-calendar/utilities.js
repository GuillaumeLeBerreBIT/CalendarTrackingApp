'use strict';

const $ = selector => document.querySelector(selector);
const utility = $('#utility');
const editor = $('#editor');
const calendar = $('#calendar-preview');
const today = '2026-12-02';
const storageKey = 'eventli-winter-utilities-v1';
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const glyphs = {
  calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',
  tasks:'M4 10v10h15v-7 M8 10l4 4L21 4',
  shopping:'M5 8h14l1 13H4z M9 9V7a3 3 0 0 1 6 0v2',
  groups:'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M12 7a3 3 0 1 1-6 0a3 3 0 0 1 6 0 M20 20v-2a4 4 0 0 0-3-4 M16 4a3 3 0 0 1 0 6',
  habits:'M12 2c1 6 6 7 6 13a6 6 0 0 1-12 0c0-4 3-7 6-13z',
  routines:'M3 10V9a4 4 0 0 1 4-4h13 M17 2l3 3-3 3 M21 14v1a4 4 0 0 1-4 4H4 M7 16l-3 3 3 3',
  countdowns:'M6 3h12 M6 21h12 M8 3v3c0 3 4 4 4 6s-4 3-4 6v3 M16 3v3c0 3-4 4-4 6s4 3 4 6v3',
  more:'M5 12h.01 M12 12h.01 M19 12h.01',
  check:'M5 12l4 4L19 6', next:'M9 5l7 7-7 7', plus:'M12 5v14 M5 12h14',
  bell:'M5 17c2-3 2-4 2-8a5 5 0 0 1 10 0c0 4 0 5 2 8H5z M10 20c1 1 3 1 4 0'
};
function icon(key, size = 17) {
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(key==='more'?3.5:1.6)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[key]+'"/></svg>';
}
const labels = {calendar:'Calendar',tasks:'Tasks & shopping',shopping:'Shopping',groups:'Groups',habits:'Habits',routines:'Routines',countdowns:'Countdowns',more:'More',notifications:'Notifications'};
const groupColors = {Family:'#d97706',Friends:'#db2777',Work:'#0d9488',Personal:'#303c39'};
const directory = {
  family:{name:'Family',description:'Shared plans for home and weekends.',members:['Guillaume','Lou','Camille','Alex'],events:[
    [6,'Family lunch','13:00'],[17,'Recital','18:00'],[20,'Brunch','11:00'],[24,'Winter break','24–27 December']]},
  friends:{name:'Friends',description:'Dinner dates, book club and trips together.',members:['Guillaume','Lou','Sam'],events:[
    [2,'Dinner at Lou’s','19:00'],[4,'Film night','20:00'],[8,'Book club','18:30'],[11,'Weekend in Ghent','11–13 December'],[19,'Gift swap','17:00'],[31,'New Year’s Eve','20:00']]},
  work:{name:'Work',description:'Plans shared with the studio.',members:['Guillaume','Noor','Alex'],events:[
    [1,'Team lunch','12:00'],[2,'Studio sync','09:30'],[10,'Review','10:00'],[15,'Team lunch','12:00'],[22,'Studio lunch','12:30']]}
};
const item=(title,owner='',done=false)=>({title,owner,done});
const seed = {
  tasks:[
    {name:'Around the house',group:'Family',rows:[item('Return the library books','Lou'),item('Book the boiler service','Guillaume'),item('Pick up the repaired bike','Alex'),item('Confirm Sunday lunch','Camille',true)]},
    {name:'Weekend in Ghent',group:'Friends',rows:[item('Check train times','Sam'),item('Reserve a table for Friday','Lou'),item('Share the apartment address','Guillaume',true)]},
    {name:'My errands',group:'Personal',rows:[item('Collect the photo prints'),item('Post the birthday card')]}],
  shopping:[
    {name:'Market basket',group:'Family',rows:[item('Leeks','3'),item('Sourdough bread','1 loaf'),item('Apples','1 kg'),item('Carrots','1 bunch'),item('Rolled oats','500 g',true)]},
    {name:'Sunday lunch',group:'Family',rows:[item('New potatoes','1 kg'),item('Fresh rosemary','1 bunch'),item('Apple juice','1 bottle')]},
    {name:'Pantry',group:'Personal',rows:[item('Olive oil','1 bottle'),item('Coffee beans','250 g',true)]}],
  habits:[
    {name:'Read a chapter',frequency:'Daily',logs:[true,true,false]},
    {name:'Take a lunchtime walk',frequency:'3 times a week',logs:[true,false,true]},
    {name:'Practise the piano',frequency:'Daily',logs:[false,true,false]},
    {name:'Water the houseplants',frequency:'Once a week',logs:[false,true,false]}],
  routines:[
    {name:'Studio sync',group:'Work',weekday:3,time:'09:30'},
    {name:'Saturday market',group:'Personal',weekday:6,time:'09:00'},
    {name:'Sunday lunch',group:'Family',weekday:0,time:'13:00'}],
  countdowns:[{name:'Weekend in Ghent',date:'2026-12-11'},{name:'Winter break',date:'2026-12-24'},{name:'New Year’s Eve',date:'2026-12-31'}]
};
let data;
try { data = JSON.parse(localStorage.getItem(storageKey)) || structuredClone(seed); } catch { data = structuredClone(seed); }
function save(message) {
  try { localStorage.setItem(storageKey,JSON.stringify(data)); } catch {}
  render(false);
  $('#feedback').textContent=message;
}
const href=(page,detail='')=>'#'+page+(detail!==''?'/'+encodeURIComponent(detail):'');
const active=condition=>condition?' aria-current="page"':'';
function route() {
  const [name, detail=''] = location.hash.slice(1).split('/');
  return {page:Object.hasOwn(labels,name)?name:'calendar', detail};
}
function mast(title, subtitle, image) {
  return '<header class="utilmast"><div><h1 tabindex="-1">'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div>'+(image?'<img alt="" src="art/'+image+'.webp">':'')+'</header>';
}
function button(label,command,index='',style='action') {
  return '<button type="button" class="'+style+'" data-command="'+command+'" data-index="'+index+'">'+(style==='action'?icon('plus',15):'')+esc(label)+'</button>';
}
const dot = group=>'<i aria-hidden="true" class="dot" style="background:'+groupColors[group]+'"></i>';
function sectionHead(title,summary) {
  return '<div class="paperhead"><div><h2>'+esc(title)+'</h2><p class="sub">'+esc(summary)+'</p></div></div>';
}
function switcher(page) {
  return '<nav class="pills" aria-label="List type"><a href="#tasks"'+active(page==='tasks')+'>Tasks</a><a href="#shopping"'+active(page==='shopping')+'>Shopping</a></nav>';
}
function listIndex(title,options,selected,prefix='') {
  const links=options.map(o=>'<a class="indexlink" href="'+o.link+'"'+active(o.id===selected)+'>'+dot(o.group)+esc(o.title)+'<small>'+o.count+'</small></a>').join('');
  const choices=options.map(o=>'<option value="'+o.link+'"'+(o.id===selected?' selected':'')+'>'+esc(o.title)+'</option>').join('');
  return '<aside class="listnav">'+prefix+'<p class="sideheading">'+esc(title)+'</p>'+links+'<label class="mobile-picker"><span class="sr-only">'+esc(title)+'</span><select data-route-select>'+choices+'</select></label></aside>';
}
function listsPage(kind,detail) {
  const lists=data[kind], index=Object.hasOwn(lists,Number(detail))&&Number.isInteger(+detail)?Number(detail):0;
  const list=lists[index],shopping=kind==='shopping', done=list.rows.filter(r=>r.done).length;
  const options=lists.map((l,i)=>({id:i,title:l.name,group:l.group,link:href(kind,i),count:l.rows.filter(r=>!r.done).length}));
  const unfinished=lists.reduce((sum,l)=>sum+l.rows.filter(r=>!r.done).length,0);
  const rows=list.rows.map((r,i)=>({r,i})).sort((a,b)=>a.r.done-b.r.done).map(({r,i})=>
    '<label class="entry"><input type="checkbox" data-row="'+i+'" data-list="'+index+'"'+(r.done?' checked':'')+'><span class="entry-text">'+esc(r.title)+'</span><span class="by">'+esc(r.owner)+'</span></label>').join('');
  const noun=shopping?'items to pick up':'open tasks';
  return mast(shopping?'Shopping':'Tasks', unfinished+' '+noun+' across '+lists.length+' lists',kind)+
    '<div class="utilbody">'+listIndex('Your lists',options,index,switcher(kind))+
    '<section class="paperlist"><div class="paperhead"><div><h2>'+esc(list.name)+'</h2><p class="sub">'+esc(list.group)+' · '+(list.group==='Personal'?'Just me':'Shared list')+'</p></div><span class="count">'+done+' of '+list.rows.length+(shopping?' picked up':' complete')+'</span></div><div class="entries">'+rows+'</div>'+
    '<form class="quickadd" data-list="'+index+'"><input name="name" aria-label="Add '+(shopping?'an item':'a task')+'" placeholder="Add '+(shopping?'an item':'a task')+'…" maxlength="120" required><button class="action" type="submit">'+icon('plus',15)+'Add</button></form></section></div>';
}
function groupsPage(detail) {
  const key=Object.hasOwn(directory,detail)?detail:'family',g=directory[key];
  const options=Object.entries(directory).map(([id,obj])=>({id,title:obj.name,group:obj.name,link:href('groups',id),count:obj.members.length}));
  const events=g.events.filter(([day])=>day>=2);
  return mast('Groups','3 shared calendars','groups')+'<div class="utilbody">'+listIndex('Your groups',options,key)+
    '<section class="paperlist">'+sectionHead(g.name,g.description)+'<div class="wideinner"><h3>Upcoming events</h3>'+events.map(([d,title,time])=>
    '<div class="eventline"><span class="stamp"><b>'+d+'</b>Dec</span><div class="record-main"><h3>'+esc(title)+'</h3><span class="sub">'+esc(time)+'</span></div>'+dot(g.name)+'</div>').join('')+'</div><div class="groupmembers"><h3>Members</h3><div class="people">'+g.members.map(name=>'<span class="person"><span class="monogram">'+name[0]+'</span>'+esc(name)+'</span>').join('')+'</div></div></section></div>';
}
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function habitsPage() {
  const logged=data.habits.filter(h=>h.logs[2]).length;
  const rows=data.habits.map((h,i)=>{
    const history=days.map((day,d)=>'<span class="daymark '+(d>2?'future':h.logs[d]?'on':'')+'" data-day="'+day+'" aria-label="'+day+': '+(d>2?'upcoming':h.logs[d]?'logged':'not logged')+'">'+(h.logs[d]?icon('check',13):'')+'</span>').join('');
    return '<div class="habitline"><div class="record-main"><h3>'+esc(h.name)+'</h3><p class="sub">'+esc(h.frequency)+'</p></div><div class="weekmarks">'+history+'</div><label class="log"><input type="checkbox" class="habit-check" data-habit="'+i+'" aria-label="Log '+esc(h.name)+' today"'+(h.logs[2]?' checked':'')+'>'+(h.logs[2]?'Logged':'Log today')+'</label></div>';
  }).join('');
  return mast('Habits',logged+' of '+data.habits.length+' logged today · Wednesday, 2 December','habits')+
    '<section class="narrow"><div class="inlinehead"><div><h2>This week</h2><p class="sub">30 November – 6 December</p></div>'+button('New habit','habit')+'</div><div class="paperlist"><div class="habitline trackerhead"><span>Habit</span><div class="weekmarks">'+days.map(d=>'<span class="weeklabel">'+d+'</span>').join('')+'</div><span style="text-align:right">Today</span></div>'+rows+'</div></section>';
}
const longDays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const dayOffset=day=>(day-3+7)%7;
function routinesPage() {
  const rows=data.routines.map((r,index)=>({r,index})).sort((a,b)=>dayOffset(a.r.weekday)-dayOffset(b.r.weekday)||a.r.time.localeCompare(b.r.time))
    .map(({r,index})=>'<div class="record"><span class="stamp"><b>'+String(2+dayOffset(r.weekday)).padStart(2,'0')+'</b>Dec</span><div class="record-main"><h3>'+esc(r.name)+'</h3><p class="sub">Every '+longDays[r.weekday]+' · '+esc(r.time)+'</p></div><span class="nexttime">'+dot(r.group)+' '+esc(r.group)+'</span>'+button('Edit','routine',index,'quiet')+'</div>').join('');
  return mast('Routines','Recurring events on your calendar','routines')+'<section class="narrow"><div class="inlinehead"><h2>Next occurrences</h2>'+button('New routine','routine')+'</div><div class="paperlist wideinner">'+rows+'</div></section>';
}
function countdownsPage() {
  const rows=data.countdowns.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(c=>{
    const diff=Math.round((Date.parse(c.date)-Date.parse(today))/86400000);
    const date=new Date(c.date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    return '<div class="record"><span class="countnum"><b>'+diff+'</b> '+(diff===1?'day':'days')+'</span><div class="record-main"><h3>'+esc(c.name)+'</h3><p class="sub">'+esc(date)+'</p></div></div>';
  }).join('');
  return mast('Countdowns','As of Wednesday, 2 December 2026','countdowns')+'<section class="narrow"><div class="inlinehead"><h2>Coming up</h2>'+button('Add countdown','countdown')+'</div><div class="paperlist wideinner">'+rows+'</div></section>';
}
function morePage() {
  const tools=['tasks','shopping','groups','habits','routines','countdowns'];
  return mast('More','Guillaume’s workspace','')+'<section class="narrow"><h2>Your utilities</h2><ul class="dirlinks">'+tools.map(k=>'<li><a href="'+href(k)+'">'+icon(k)+esc(k==='tasks'?'Tasks':labels[k])+icon('next',16)+'</a></li>').join('')+'</ul></section>';
}
function notificationsPage() {
  return mast('Notifications','Wednesday, 2 December 2026','')+'<section class="narrow">'+sectionHead('All caught up','You have no new notifications.')+'</section>';
}
function navLink(page,current,mobile=false) {
  const selected=page===current||(page==='tasks'&&current==='shopping')||(page==='more'&&mobile&&['routines','countdowns','notifications'].includes(current));
  const label=page==='tasks'&&mobile?'Tasks':labels[page];
  return '<a href="'+href(page)+'" class="tab'+(selected?' active':'')+'"'+active(selected)+'>'+icon(page,mobile?21:17)+esc(label)+'</a>';
}
function render(moveFocus=true) {
  const {page,detail}=route();
  const isCalendar=page==='calendar';
  if(editor.open) editor.close();
  document.body.classList.toggle('utility-open',!isCalendar);
  calendar.hidden=!isCalendar;
  utility.hidden=isCalendar;
  const nav=['calendar','tasks','groups','habits'];
  $('.fullnav').innerHTML=nav.concat('routines','countdowns').map(k=>navLink(k,page)).join('');
  $('.bottom').innerHTML=nav.concat('more').map(k=>navLink(k,page,true)).join('');
  const views={tasks:()=>listsPage('tasks',detail),shopping:()=>listsPage('shopping',detail),groups:()=>groupsPage(detail),habits:habitsPage,routines:routinesPage,countdowns:countdownsPage,more:morePage,notifications:notificationsPage};
  utility.innerHTML=isCalendar?'':views[page]();
  document.title='Eventli · '+(isCalendar?'December 2026':labels[page]);
  if(moveFocus) {
    utility.scrollTop=0;
    window.scrollTo(0,0);
    const heading=(isCalendar?calendar:utility).querySelector('h1');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
  }
}
function field(title,input) {
  return '<label class="formfield">'+esc(title)+input+'</label>';
}
const nameInput=value=>'<input name="name" maxlength="120" required value="'+esc(value)+'">';
const option=(value,label,selected)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
function editForm(type,index) {
  const existing=(type==='routine'&&index!=='')?data.routines[Number(index)]:null;
  const title=type==='habit'?'New habit':type==='countdown'?'Add countdown':existing?'Edit routine':'New routine';
  let fields=field('Name',nameInput(existing?.name||''));
  if(type==='habit') fields+=field('Frequency','<select name="frequency">'+['Daily','Once a week','3 times a week'].map(f=>option(f,f,false)).join('')+'</select>');
  if(type==='countdown') fields+=field('Date','<input type="date" name="date" min="'+today+'" required>');
  if(type==='routine') {
    fields+=field('Repeats every','<select name="weekday">'+longDays.map((d,i)=>option(i,d,i===(existing?.weekday??3))).join('')+'</select>');
    fields+=field('Time','<input type="time" name="time" required value="'+esc(existing?.time||'09:00')+'">');
    fields+=field('Calendar','<select name="group">'+Object.keys(groupColors).map(g=>option(g,g,g===(existing?.group||'Family'))).join('')+'</select>');
  }
  editor.setAttribute('aria-labelledby','form-title');
  editor.innerHTML='<form data-editor="'+type+'" data-index="'+esc(index)+'"><h2 id="form-title">'+title+'</h2>'+fields+'<div class="dialogactions"><button type="button" class="quiet" data-cancel>Cancel</button><button type="submit" class="action">Save</button></div></form>';
  editor.showModal();
  editor.querySelector('input').focus();
}
function named(form) {
  const input=form.elements.name;
  const value=input.value.trim();
  if(!value){input.setCustomValidity('Enter a name.');input.reportValidity();return '';}
  return value;
}
document.addEventListener('input',e=>{if(e.target.name==='name')e.target.setCustomValidity('');});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.matches('[data-route-select]')){location.hash=el.value;return;}
  if(el.matches('[data-row]')) {
    const row=data[route().page][+el.dataset.list].rows[+el.dataset.row];
    row.done=el.checked; save(row.title+(row.done?' checked off.':' reopened.'));
    utility.querySelector('[data-row="'+el.dataset.row+'"]').focus({preventScroll:true});
  }
  if(el.matches('[data-habit]')) {
    const h=data.habits[+el.dataset.habit];h.logs[2]=el.checked;save(h.name+(el.checked?' logged.':' log removed.'));
    utility.querySelector('[data-habit="'+el.dataset.habit+'"]').focus({preventScroll:true});
  }
});
document.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-command]');
  if(cmd)editForm(cmd.dataset.command,cmd.dataset.index);
  if(e.target.closest('[data-cancel]')||e.target===editor)editor.close();
});
document.addEventListener('submit',e=>{
  const form=e.target;
  if(!form.matches('.quickadd,[data-editor]'))return;
  e.preventDefault();
  const name=named(form);
  if(!name)return;
  const fields=new FormData(form);
  if(form.matches('.quickadd')){
    data[route().page][+form.dataset.list].rows.push(item(name));
    save(name+' added.');utility.querySelector('.quickadd input').focus({preventScroll:true});return;
  }
  const type=form.dataset.editor;
  if(type==='habit')data.habits.push({name,frequency:fields.get('frequency'),logs:[false,false,false]});
  if(type==='countdown')data.countdowns.push({name,date:fields.get('date')});
  if(type==='routine') {
    const routine={name,group:fields.get('group'),weekday:Number(fields.get('weekday')),time:fields.get('time')};
    if(form.dataset.index==='')data.routines.push(routine);else data.routines[+form.dataset.index]=routine;
  }
  editor.close();save(name+' saved.');
  utility.querySelector('[data-command="'+type+'"][data-index="'+form.dataset.index+'"]')?.focus({preventScroll:true});
});
$('.account').innerHTML='<a href="#notifications" aria-label="Notifications">'+icon('bell',20)+'</a><a href="#more" aria-label="Your workspace"><span class="avatar">GL</span></a>';
const moreLink=document.createElement('a');
moreLink.href='#more';moreLink.className='toolsMore';moreLink.setAttribute('aria-label','More utilities');moreLink.innerHTML=icon('more');
$('.toolsMore').replaceWith(moreLink);
window.addEventListener('hashchange',()=>render());
render(false);
