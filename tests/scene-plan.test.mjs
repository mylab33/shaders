import test from 'node:test';
import assert from 'node:assert/strict';
import {newScene,newObject,validateScene} from '../src/scene-project.js';
import {proposeScene,sceneContext} from '../src/scene-plan.js';

test('create visible animated solids and effects without replacing the input',()=>{
 const original={...newScene(),objects:[newObject('shape')]};
 const next=proposeScene(original,true,{title:'Winter',add:[
   {type:'shape',shape:'cylinder',animation:{type:'bounce'}},
   {type:'effect',effect:{type:'snow'}}
 ]});
 assert.equal(next.objects[0].solid,true);
 assert.equal(next.objects[0].animation.type,'bounce');
 assert.equal(next.objects[1].effect.type,'snow');
 assert.equal(original.objects.length,1);
 assert.deepEqual(validateScene(next),next);
});
test('edit and remove by id, preserve geometry, exclude source and audio from requests',()=>{
 const a=newObject('shape',{geometry:{extrusion:'Shadow',shadowX:25,shadowY:-25}});
 const b=newObject('shape');
 const scene={...newScene(),objects:[a,b]};
 const context=sceneContext({...scene,objects:[{...a,shader:{source:'private'},sound:{asset:'private'}}]},false);
 assert.doesNotMatch(JSON.stringify(context),/private/);
 const next=proposeScene(scene,false,{update:[{id:a.id,geometry:{shadowX:-40}}],remove:[b.id]});
 assert.deepEqual(next.objects[0].geometry,{extrusion:'Shadow',shadowX:-40,shadowY:-25});
 assert.equal(next.objects.length,1);
 for(const patch of [{geometry:{shadowX:81}},{type:'model'},{shader:{}},{position:[1,2]}])
  assert.throws(()=>proposeScene(scene,false,{update:[{id:a.id,...patch}]}));
 assert.throws(()=>proposeScene(scene,false,{remove:['missing']}));
});
