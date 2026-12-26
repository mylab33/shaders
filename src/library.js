import {buildSceneArchive, openScene} from './scene-project.js?v=motion-scale1';

export function setupLibrary({run, current, replace, confirmReplaceDraft, report}) {
  const el = id => document.getElementById(id);
  const versions = el('versions');
  async function request(path='',options={}) {
    const response = await fetch('/api/scenes'+path,{...options,cache:'no-store',redirect:'manual'});
    if (!response.ok) throw Error(({409:'Another upload in progress. Try again.',507:'Library full.',413:'Archive too large.',400:'Invalid scene archive.'})[response.status] || 'Library unavailable. Check your connection or sign in again.');
    return response;
  }
  async function refresh() {
    const items = await (await request()).json();
    versions.replaceChildren(...items.map(item => new Option(
      item.title+' · '+item.author+' · '+new Date(item.date).toLocaleString()+' · '+Math.ceil(item.size/1024)+' KB',item.id)));
    if (!items.length) versions.add(new Option('No shared scenes yet',''));
    el('load-version').disabled = !items.length;
  }
  el('refresh-library').onclick = () => run(refresh);
  el('publish-version').onclick = () => run(async () => {
    const {project,files} = current();
    report('Packing '+project.title+'…');
    const body = await buildSceneArchive(project,files);
    await request('',{method:'POST',headers:{'Content-Type':'application/zip'},body});
    report('Shared '+project.title+'.');
    await refresh();
  });
  el('load-version').onclick = () => run(async () => {
    if (!versions.value || !confirmReplaceDraft()) return;
    const archive = await (await request('/'+versions.value)).blob();
    const imported = await openScene(archive);
    await replace(imported.scene,imported.files);
    report('Opened '+imported.scene.title+' as a local draft.');
  });
  return refresh;
}
