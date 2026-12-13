import test from 'node:test';
import assert from 'node:assert/strict';
import opentype from 'opentype.js';
import {createScenePreview} from '../src/scene-preview.js';
import {newScene,newObject,buildSceneArchive,openScene,pruneUnusedAssets} from '../src/scene-project.js';

test('two text objects share font bytes and restore independent geometry', async () => {
  const path = new opentype.Path();
  path.moveTo(0,0); path.lineTo(600,0); path.lineTo(300,700); path.close();
  const font = new opentype.Font({familyName:'Test',styleName:'Regular',unitsPerEm:1000,ascender:800,descender:-200,
    glyphs:[new opentype.Glyph({name:'.notdef',advanceWidth:500,path:new opentype.Path()}),
      new opentype.Glyph({name:'A',unicode:65,advanceWidth:650,path})]});
  const blob = new Blob([font.toArrayBuffer()]);
  const scene = newScene();
  scene.assets = ['shared','unused'].map(id => ({id,type:'font',name:id+'.otf'}));
  const files = new Map(scene.assets.map(({id}) => [id,blob]));
  assert.equal(pruneUnusedAssets(scene,files,true).files.size,2);
  scene.objects = ['Linear','Twist'].map(extrusion => newObject('shape',{
    asset:'shared',text:'AA',geometry:{extrusion,depth:.2,previewEdges:true}
  }));
  const saved = await openScene(await buildSceneArchive(scene,files));
  assert.deepEqual([...saved.files.keys()],['shared']);
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  for (const [i,object] of saved.scene.objects.entries()) {
    assert.deepEqual(object.geometry,scene.objects[i].geometry);
    const entry = await preview.build(object,saved.files.get(object.asset),undefined,'font');
    assert.equal(entry.text.children.length,2);
    assert.ok(entry.text.children[0].children[0].isLineSegments);
    assert.ok(entry.textFit.every(value => Number.isFinite(value) && value>0));
    preview.disposal(entry);
  }
});
