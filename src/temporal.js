function bounded(value,fallback,min,max) {
  return Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):fallback;
}

export function temporalSettings(settings={}) {
  const speed=bounded(settings.speed,0,0,3);
  return {
    duration:bounded(settings.duration,8,.1,600),
    speed,
    loop:true,
    animation:speed>0?'Dynamic':'None',
    phaseMode:['Synchronized','Sequential','Random'].includes(settings.phaseMode)?settings.phaseMode:'Synchronized',
    phaseSpread:bounded(settings.phaseSpread,1,0,1)
  };
}

export function restoreTemporalSettings(settings={}) {
  let speed=settings.speed;
  if(settings.animation==='None')speed=0;
  if(settings.animation==='Slow')speed=Math.round(bounded(speed,1,0,3)*35)/100;
  if(settings.animation==='Dynamic')speed=bounded(speed,1,0,3);
  return temporalSettings({...settings,speed});
}

export function advanceTime(time,delta,settings) {
  const {speed,duration}=temporalSettings(settings);
  if(speed===0)return time;
  return (Math.max(0,time)+Math.max(0,delta)*speed)%duration;
}

export function temporalSample(time,settings,index=0,count=1,codepoint=65) {
  const {duration,phaseMode,phaseSpread}=temporalSettings(settings);
  const offset=phaseSpread*(phaseMode==='Sequential'?index/Math.max(1,count):
    phaseMode==='Random'?((Math.imul(codepoint,2654435761)>>>0)/4294967296):0);
  const value=(Math.max(0,time)+offset*duration)%duration;
  return {time:value,phase:value/duration};
}

export function temporalContract(settings) {
  return {contract:'voxen-time/v1',mode:'procedural-stateless',...temporalSettings(settings),
    initialTime:0,autoplay:false,
    uniforms:{u_time:'local playback seconds',u_phase:'local normalized cycle'},
    phaseIndex:'manifest glyph order',randomSeed:'Unicode codepoint',
    randomAlgorithm:'uint32(codepoint * 2654435761) / 4294967296'};
}
