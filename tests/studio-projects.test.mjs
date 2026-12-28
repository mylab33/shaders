import test from 'node:test';
import assert from 'node:assert/strict';
import {setupProjects} from '../src/projects.js';
import {newScene} from '../src/scene-project.js';

test('studio starts without an editable scene and keeps the active project if creation fails',async()=>{
  const elements = {};
  const getElementById = id => elements[id] ??= {dataset:{},classList:{toggle(){}}};
  const select = getElementById('project-list');
  select.options = [{value:'',disabled:true}];
  select.add = option => select.options.push(option);
  globalThis.Option = class { constructor(text,value){ Object.assign(this,{text,value}); } };
  globalThis.document = {getElementById,addEventListener(){}};
  globalThis.window = {addEventListener(){}};
  globalThis.location = new URL('https://studio.test/');
  globalThis.history = {replaceState(_,__,url){ location.href=new URL(url,location).href; }};
  globalThis.WebSocket = class {};
  let locked, loaded;
  const projects = setupProjects({
    setReadOnly:value=>{ locked=value; },
    load:async scene=>{ loaded=scene; }
  });
  assert.equal(locked,true);
  assert.equal(select.value,'');
  const scene = {...newScene(),title:'First'};
  globalThis.fetch = async (url,options)=>{
    assert.equal(url,'/api/projects');
    assert.equal(options.method,'POST');
    return Response.json({id:'a'.repeat(32),title:scene.title,revision:1,files:{},editing:true});
  };
  await projects.create(scene,new Map());
  assert.equal(loaded,scene);
  assert.equal(select.value,'a'.repeat(32));
  assert.equal(location.search,'?project='+select.value);
  globalThis.fetch = async ()=>Response.json({error:'Storage full'},{status:507});
  await assert.rejects(projects.create(newScene(),new Map()),/Storage full/);
  assert.equal(loaded,scene);
  assert.equal(select.value,'a'.repeat(32));
});
