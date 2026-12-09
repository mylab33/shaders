export function temporalSettings(settings={}) {
  const bounded=(value,fallback,min,max)=>Number.isFinite(Number(value))?
    Math.min(max,Math.max(min,Number(value))):fallback;
  return {
    duration:bounded(settings.duration,8,.1,600),
    speed:bounded(settings.speed,1,0,3),
    loop:settings.loop!==false,
    animation:['None','Slow','Dynamic'].includes(settings.animation)?settings.animation:'None',
    phaseMode:['Synchronized','Sequential','Random'].includes(settings.phaseMode)?settings.phaseMode:'Synchronized',
    phaseSpread:bounded(settings.phaseSpread,1,0,1)
  };
}
export function advanceTime(time,delta,settings) {
  const s=temporalSettings(settings);
  if(s.animation==='None')return time;
  const next=Math.max(0,time+Math.max(0,delta)*s.speed*(s.animation==='Slow'?.35:1));
  return s.loop?next%s.duration:Math.min(s.duration,next);
}
export function temporalSample(time,settings,index=0,count=1,codepoint=65) {
  const s=temporalSettings(settings);
  const offset=s.phaseSpread*(s.phaseMode==='Sequential'?index/Math.max(1,count):
    s.phaseMode==='Random'?((Math.imul(codepoint,2654435761)>>>0)/4294967296):0);
  const seconds=s.animation==='None'?0:Math.max(0,time)+offset*s.duration;
  const value=s.loop?seconds%s.duration:Math.min(s.duration,seconds);
  return {time:value,phase:value/s.duration};
}
export function temporalContract(settings) {
  return {contract:'voxen-time/v1',mode:'procedural-stateless',...temporalSettings(settings),
    initialTime:0,autoplay:false,
    uniforms:{u_time:'local playback seconds',u_phase:'local normalized cycle'},
    phaseIndex:'manifest glyph order',randomSeed:'Unicode codepoint',
    randomAlgorithm:'uint32(codepoint * 2654435761) / 4294967296'};
}
