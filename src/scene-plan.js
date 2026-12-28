import {newScene,newObject,validateScene} from './scene-project.js?v=motion-scale1';
import {defaultEffect} from './scene-effects.js';

export function sceneContext(project, create) {
  const {title,duration,objects}=create ? newScene() : project;
  return {create,title,duration,assets:project.assets.filter(a=>['model','font','alphabet'].includes(a.type)),
    objects:objects.map(({shader,shaderEdits,sound,...properties})=>properties)};
}

function fields(value,allowed) {
  if (!value || typeof value!=='object' || Array.isArray(value) ||
      Object.keys(value).some(key=>!allowed.includes(key))) throw Error('Unsupported scene proposal field.');
}

const common=['name','position','rotation','scale','animation','keyframes','start','end'];
const specific={shape:['shape','dimensions','color','solid','text','enter','geometry','asset'],model:['asset'],effect:['effect']};
function properties(type,patch,prior) {
  if (!Object.hasOwn(specific,type)) throw Error('Unknown object type.');
  fields(patch,[...common,...specific[type]]);
  const result={...patch};
  for (const key of ['animation','geometry','effect']) {
    if (!(key in patch)) continue;
    const defaults=key==='effect' ? defaultEffect(patch.effect.type) : {};
    result[key]={...defaults,...prior[key],...patch[key]};
  }
  if ('solid' in patch && typeof patch.solid!=='boolean') throw Error('Expected a solid shape flag.');
  if (patch.text && !(patch.asset ?? prior.asset)) throw Error('Import a font in Files before adding text.');
  return result;
}

export function proposeScene(project,create,plan) {
  fields(plan,['title','duration','add','update','remove']);
  const {add=[],update=[],remove=[],...settings}=plan;
  if (![add,update,remove].every(Array.isArray) || (!add.length && (create || !Object.keys(settings).length && !update.length && !remove.length)))
    throw Error('Expected a scene proposal with changes.');
  const base=create ? {...newScene(),assets:sceneContext(project,true).assets} : project;
  const objects=new Map(base.objects.map(o=>[o.id,o]));
  const changed=new Set();
  for (const id of remove) if (!objects.delete(id)) throw Error('Unknown object to remove.');
  for (const {id,...patch} of update) {
    const prior=objects.get(id);
    if (!prior || changed.has(id)) throw Error('Unknown or repeated object to edit.');
    changed.add(id);
    objects.set(id,{...prior,...properties(prior.type,patch,prior)});
  }
  for (const {type,...patch} of add) {
    const object=newObject(type, type==='shape' ? {shape:patch.shape ?? 'square',solid:!patch.text} : {});
    objects.set(object.id,{...object,...properties(type,patch,object)});
  }
  return validateScene({...base,...settings,objects:[...objects.values()]});
}
