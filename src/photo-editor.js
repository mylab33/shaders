import {detectPhotoOutlines, generatedGlyph} from './photo-glyphs.js?v=fonts1';

export function isPhotoFile(file) {
  return ['image/png','image/jpeg','image/webp'].includes(file.type)||/\.(png|jpe?g|webp)$/i.test(file.name);
}

async function readPhoto(file) {
  if(file.size>20*1024*1024)throw Error('Photo limited to 20 MB.');
  const url=URL.createObjectURL(file);
  try{
    const photo=new Image();
    photo.src=url;
    await photo.decode();
    const scale=Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(2,Math.round(photo.naturalWidth*scale));
    canvas.height=Math.max(2,Math.round(photo.naturalHeight*scale));
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(photo,0,0,canvas.width,canvas.height);
    const {data}=context.getImageData(0,0,canvas.width,canvas.height);
    let total=0,count=0;
    for(let i=0;i<data.length;i+=4){
      if(data[i+3]<128)continue;
      total+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
      count++;
    }
    context.globalCompositeOperation='destination-over';
    context.fillStyle=total/Math.max(1,count)>128?'#171717':'#ffffff';
    context.fillRect(0,0,canvas.width,canvas.height);
    return {pixels:context.getImageData(0,0,canvas.width,canvas.height),image:canvas.toDataURL('image/jpeg',.92)};
  }finally{
    URL.revokeObjectURL(url);
  }
}

export function initPhotoEditor({targets,selected,onChange,ai,useMaterialReference}) {
  const $=id=>document.getElementById(id),status=$('photo-generation-status');
  const convert=$('photo-convert');
  let outlines={},active=false,generating,editCharacter,reference,selectedFile;

  function clearSelection() {
    if(!selectedFile)return;
    selectedFile=undefined;
    message('');
    syncControls();
  }

  function message(text,error=false) {
    status.textContent=text;
    status.dataset.error=String(error);
  }

  function update(next,character,replacing=false) {
    onChange(next,character,replacing);
    outlines=next;
    active=true;
    syncControls();
  }

  function syncControls() {
    const character=selected();
    const glyph=outlines[character];
    const total=Object.keys(outlines).length;
    const captured=Object.values(outlines).filter(entry=>entry.source==='captured').length;
    const missing=targets().filter(letter=>!Object.hasOwn(outlines,letter)).length;
    const busy=Boolean(generating);
    $('photo-tools').hidden=!active;
    $('photo-summary').textContent=captured+' from photos · '+(total-captured)+' generated · '+missing+' missing';
    $('photo-complete').disabled=busy||!missing||!total;
    $('photo-cancel').hidden=!busy;
    convert.hidden=!selectedFile;
    convert.disabled=busy;
    $('photo-reference').hidden=!reference;
    $('photo-reference').disabled=busy;
    for(const id of ['font-model','font-upload','photo-direction','custom-chars'])$(id).disabled=busy;
    document.querySelector('[data-file-input="font-upload"]').disabled=busy;
    $('photo-adjust').hidden=!active;
    $('photo-adjust-title').textContent=character+' · '+(glyph?.source||'missing');
    $('photo-apply').disabled=busy||!glyph;
    $('photo-generate-one').disabled=busy||!total||glyph?.source==='captured';
    $('photo-generate-one').textContent=glyph?.source==='generated'?'Regenerate glyph':'Generate selected glyph';
    if(character!==editCharacter){
      editCharacter=character;
      $('photo-width').value=$('photo-height').value='100';
      $('photo-offset').value='0';
    }
  }

  $('photo-reference').onclick=()=>{if(reference)useMaterialReference(reference);};
  $('photo-apply').onclick=()=>{
    const character=selected(),glyph=outlines[character];
    if(!glyph||generating)return;
    const width=$('photo-width'),height=$('photo-height'),offset=$('photo-offset');
    if(![width,height,offset].every(input=>input.value!==''&&input.reportValidity()))return;
    try{
      const xScale=Number(width.value)/100,yScale=Number(height.value)/100,dy=Number(offset.value);
      const contours=glyph.contours.map(contour=>contour.map(([x,y])=>[Math.round(x*xScale),Math.round(y*yScale+dy)]));
      editCharacter=undefined;
      update({...outlines,[character]:{...glyph,contours,advance:Math.round(glyph.advance*xScale)}},character);
      message(character+' adjusted.');
    }catch(error){
      message(error.message,true);
    }
  };

  async function run(operation) {
    if(generating)return;
    if(!$('font-model').value.trim())return message('Enter a model in OpenAI settings.',true);
    generating=new AbortController();
    const {signal}=generating;
    status.setAttribute('aria-busy','true');
    syncControls();
    let completed=0;
    try{
      message('Connecting to OpenAI…');
      if(!await ai.waitForKey(signal)){
        message(signal.aborted?'Conversion canceled.':'Connect OpenAI to convert the photo.');
        return;
      }
      await operation(signal,count=>{completed+=count;});
    }catch(error){
      const reason=signal.aborted?'Conversion canceled.':['AbortError','TimeoutError'].includes(error.name)?'The OpenAI request timed out.':error.message;
      message(reason+(completed?' '+completed+' outlines saved.':''),!signal.aborted);
    }finally{
      generating=null;
      status.removeAttribute('aria-busy');
      syncControls();
    }
  }

  function missingGlyphs() {
    return targets().filter(character=>!Object.hasOwn(outlines,character));
  }

  async function complete(letters,signal,saveCount) {
    if(!letters.length){message('Font ready · '+Object.keys(outlines).length+' glyphs.');return;}
    const samples=Object.entries(outlines).sort((a,b)=>Number(b[1].source==='captured')-Number(a[1].source==='captured'))
      .slice(0,24).map(([character,{advance,contours}])=>({character,advance,contours}));
    const notes=$('photo-direction').value.trim();
    let rejected=[];
    for(const batchSize of [8,4]){
      if(!letters.length)break;
      rejected=[];
      for(let start=0;start<letters.length;start+=batchSize){
        signal.throwIfAborted();
        const batch=letters.slice(start,start+batchSize);
        message('Generating glyphs '+(start+1)+'–'+(start+batch.length)+' of '+letters.length+'…');
        const result=await ai.generateOutlines(batch,samples,notes,AbortSignal.any([signal,AbortSignal.timeout(180000)]));
        signal.throwIfAborted();
        if(!Array.isArray(result))throw Error('OpenAI returned an invalid glyph list.');
        const next={...outlines};
        let count=0;
        for(const character of batch){
          if(next[character]?.source==='captured')continue;
          try{
            next[character]=generatedGlyph(result.find(glyph=>glyph?.character===character),character);
            count++;
          }catch{
            rejected.push(character);
          }
        }
        if(count){update(next);saveCount(count);}
      }
      letters=rejected;
    }
    message(rejected.length?'Some glyphs need a retry · '+rejected.join(' '):'Font ready · '+Object.keys(outlines).length+' glyphs.',Boolean(rejected.length));
  }

  $('photo-complete').onclick=()=>run((signal,count)=>complete(missingGlyphs(),signal,count));
  $('photo-generate-one').onclick=()=>{
    const character=selected();
    run((signal,count)=>complete([character],signal,count));
  };
  $('photo-cancel').onclick=()=>generating?.abort();

  convert.onclick=()=>{
    const file=selectedFile;
    if(!file||active&&!confirm('Replace the current font with a new conversion? Download it first to keep a copy.'))return;
    return run(async(signal,count)=>{
      message('Reading '+file.name+'…');
      const {pixels,image}=await readPhoto(file);
      signal.throwIfAborted();
      message('OpenAI is identifying the lettering…');
      const notes=$('photo-direction').value.trim();
      const result=await ai.analyzeLettering(image,notes,AbortSignal.any([signal,AbortSignal.timeout(180000)]));
      signal.throwIfAborted();
      const detected=detectPhotoOutlines(pixels,result);
      const characters=Object.keys(detected);
      if(!characters.length)throw Error('No usable lettering found. Try a tighter photo with clearer contrast.');
      editCharacter=undefined;
      update(detected,characters[0],true);
      reference=image;
      selectedFile=undefined;
      syncControls();
      count(characters.length);
      message(characters.length+(characters.length===1?' letter':' letters')+' detected. Review the glyphs or generate missing letters.');
    });
  };

  return {
    syncControls,
    isGenerating:()=>Boolean(generating),
    clearSelection,
    selectImage(file){
      selectedFile=file;
      message(file.name+' selected.');
      syncControls();
    },
    restore(value,enabled=Boolean(value)){
      outlines=value||{};
      active=enabled;
      editCharacter=undefined;
      syncControls();
    },
    resetWorkspace(){
      reference=undefined;
      selectedFile=undefined;
      message('');
      syncControls();
    }
  };
}
