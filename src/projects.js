import {liveChannel} from './live.js';
import JSZip from 'jszip';
import {validateScene, checkAssets, exportScene} from './scene-project.js?v=motion-scale1';

const el = id => document.getElementById(id);
const base = '/api/projects';

async function request(path='', options={}) {
  const response = await fetch(base+path, {cache:'no-store', redirect:'manual',
    signal:AbortSignal.timeout(120000), ...options});
  if (!response.ok) {
    const message = (await response.json().catch(()=>null))?.error;
    throw Error(message || 'Connection interrupted. Check your session and try again.');
  }
  return response;
}

export function setupProjects({current, load, run, busy, setReadOnly, previewPose}) {
  const session=crypto.randomUUID();
  const select=el('project-list');
  const status=el('project-status');
  const headers=(revision,type)=>({'X-Studio-Session':session, 'X-Studio-Revision':String(revision), 'Content-Type':type});
  let room, draft, pending=0, saving, syncing=false, switching=false, timer, error='';
  let filesById={};
  let live=false, wake;
  const channel=liveChannel({
    session,
    onStatus(connected) {
      if (connected === live) return;
      live=connected;
      if (room) render();
    },
    onRevision:scheduleSync,
    onPose(data) { if (!data || (room && !room.editing && !pending)) previewPose(data); }
  });
  function scheduleSync() {
    clearTimeout(wake);
    if (!room) return;
    if (busy() || syncing || saving || switching) {
      wake=setTimeout(scheduleSync,100);
      return;
    }
    void sync();
  }
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && pending && room?.editing) void flush().catch(()=>{});
  });
  function show(message='', failed=false) {
    status.textContent=message;
    status.dataset.error=String(failed);
  }
  function render() {
    el('project-picker').hidden=!!room;
    el('project-session').hidden=!room;
    el('scene-editor').classList.toggle('shared',!!room);
    setReadOnly(!!room && (!live || !room.editing));
    if (!room) return;
    el('project-heading').textContent=room.title;
    el('live-mode').textContent=!navigator.onLine?'Offline':live?'Live':'Reconnecting…';
    el('live-mode').dataset.live=String(live);
    el('project-members').textContent=(room.participants||[]).join(' · ');
    el('project-info').textContent=(room.editing?'You are editing':room.editor?'Viewing · '+room.editor+' is editing':'Viewing · No editor')+
      ' · '+room.viewers+' watching · v'+room.revision;
    el('project-session').dataset.editing=String(room.editing);
    el('give-control').hidden=!room.editing || !room.requester;
    el('requester').textContent=room.requester+' wants to edit.';
    el('project-release').hidden=!room.editing;
    el('project-take').hidden=!!room.editor || !!pending;
    el('project-request').hidden=room.editing || !room.editor || !!room.requester || !!pending;
    el('project-cancel').hidden=!room.requested;
    el('project-rescue').hidden=!pending || !(error || !room.editing);
    el('project-wait').textContent=room.requested?'Waiting for the editor…':
      !room.editing && room.requester?'Someone else requested control.':'';
    show(error || (!live?'Waiting for the live connection…':pending?'Saving changes…':room.editing?'All changes saved':'Following live changes'),!!error);
  }

  async function refresh() {
    const list=await (await request()).json();
    const previous=select.value;
    select.replaceChildren(...list.map(p=>new Option(p.title+' · '+p.author+' · v'+p.revision,p.id)));
    if (!list.length) select.add(new Option('No shared projects yet',''));
    if (list.some(p=>p.id===previous)) select.value=previous;
    el('project-open').disabled=!select.value;
  }
  async function upload(id,revision,known) {
    const {project,files}=current();
    const scene=validateScene(project);
    checkAssets(scene,files);
    const zip=new JSZip();
    zip.file('manifest.json',JSON.stringify(scene));
    for (const asset of scene.assets) {
      if (!Object.hasOwn(known,asset.id)) zip.file('assets/'+asset.id,files.get(asset.id));
    }
    const body=await zip.generateAsync({type:'blob',compression:'STORE'});
    const response=await request(id?'/'+id+'/save':'',{method:'POST',headers:headers(revision,'application/zip'),body});
    return response.json();
  }
  async function control(id,action,revision=0,target=null) {
    const response=await request('/'+id+'/control',{method:'POST',headers:headers(revision,'application/json'),
      body:JSON.stringify({action,target})});
    return response.json();
  }
  async function display(doc,initial=false) {
    const scene=validateScene(doc.scene);
    const next=new Map();
    for (const {id} of scene.assets) {
      const digest=doc.files[id];
      const cached=!initial && filesById[id]===digest && current().files.get(id);
      next.set(id,cached || await (await request('/'+doc.id+'/files/'+digest)).blob());
    }
    checkAssets(scene,next);
    await load(scene,next,!initial);
    filesById=doc.files;
  }
  function enter(doc,local=current()) {
    draft=local;
    room=doc;
    filesById=doc.files;
    error='';
    history.replaceState(null,'','?project='+room.id);
    channel.open(base+'/'+room.id+'/live');
    render();
  }
  async function join(id) {
    if (!id || room) return;
    show('Opening shared scene…');
    const doc=await control(id,'sync');
    const local=current();
    await display(doc,true);
    enter(doc,local);
  }
  function change() {
    if (!room) return false;
    pending++;
    clearTimeout(timer);
    timer=setTimeout(()=>flush().catch(()=>{}),90);
    render();
    return true;
  }
  async function flush() {
    while (saving) await saving;
    if (!pending) return;
    if (!room?.editing) throw Error('Control lost. Export your unsaved changes before leaving.');
    const sent=pending;
    saving=(async()=>{
      try {
        const saved=await upload(room.id,room.revision,filesById);
        room=saved;
        filesById=saved.files;
        pending-=sent;
        error='';
      } catch (e) {
        error=e.message;
        throw e;
      } finally {
        saving=null;
        render();
      }
    })();
    await saving;
    if (pending) await flush();
  }
  async function sync() {
    syncing=true;
    const before=room;
    try {
      const doc=await control(before.id,'sync',before.revision);
      if (before!==room || switching || saving || busy()) return scheduleSync();
      if (pending && (!doc.editing || doc.scene)) {
        room={...room, editing:false, editor:doc.editor, requester:null, requested:false};
        error='Control lost. Download your unsaved ZIP before leaving.';
      } else {
        if (doc.scene) {
          if (busy() || pending) return;
          let applied=false;
          await run(async()=>{ await display(doc); applied=true; });
          if (!applied) return;
        }
        room=doc;
        if (!pending) error='';
      }
      render();
      if (pending && room.editing) await flush();
    } catch (e) {
      error=e.message;
      render();
    } finally { syncing=false; }
  }
  async function act(action) {
    const id=room.id, target=room.ticket;
    if (pending && room.editing) {
      try { await flush(); }
      catch (e) { if (action!=='leave') throw e; }
    }
    if (action==='leave') {
      if (pending && !confirm('Discard unsaved shared edits and return to your original draft?')) return;
      await control(id,'leave',room.revision).catch(()=>{});
      await load(draft.project,draft.files,false);
      room=draft=null;
      channel.close();
      clearTimeout(wake);
      filesById={};
      pending=0;
      clearTimeout(timer);
      history.replaceState(null,'',location.pathname);
      render();
      show('Back to your local draft.');
      await refresh();
      return;
    }
    const doc=await control(id,action,room.revision,target);
    if (doc.scene) await display(doc);
    room=doc;
    error='';
    render();
  }
  function task(fn) {
    return ()=>run(async()=>{
      switching=true;
      try { await fn(); }
      catch (e) { show(e.message,true); }
      finally { switching=false; }
    });
  }
  el('project-create').onclick=task(async()=>{
    show('Sharing your draft…');
    enter(await upload('',0,{}));
    await refresh();
  });
  el('project-open').onclick=task(()=>join(select.value));
  el('project-refresh').onclick=task(refresh);
  el('project-rescue').onclick=task(()=>exportScene(current().project,current().files));
  el('project-copy').onclick=async()=>{
    try { await navigator.clipboard.writeText(location.href); show('Link copied.'); }
    catch { prompt('Share this project link',location.href); }
  };
  for (const action of ['request','take','grant','decline','release','cancel','leave']) {
    el('project-'+action).onclick=task(()=>act(action));
  }
  window.addEventListener('beforeunload',event=>{
    if (pending) { event.preventDefault(); event.returnValue=true; }
  });
  window.addEventListener('pagehide',()=>{
    if (room && !pending) fetch(base+'/'+room.id+'/control',{method:'POST',keepalive:true,
      headers:headers(room.revision,'application/json'),body:JSON.stringify({action:'leave'})}).catch(()=>{});
  });
  el('project-hub').hidden=false;
  refresh().catch(e=>show(e.message,true));
  return {change, pose(id,transform) { if (room?.editing) channel.pose(id,transform); }, async restoreLink(){
    const match=location.search.match(/^\?project=([a-f0-9]{32})$/);
    if (match) await join(match[1]).catch(e=>show(e.message,true));
  }};
}
