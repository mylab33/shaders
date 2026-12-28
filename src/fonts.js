import {initPhotoEditor,isPhotoFile} from './photo-editor.js?v=fonts1';
import {outlineFont} from './photo-glyphs.js?v=fonts1';
import {download} from './package.js?v=import-formats1';

export function setupFonts({ai,attach,setWorkspace}) {
  const $=id=>document.getElementById(id);
  const input=$('font-upload'), text=$('font-text'), grid=$('font-grid');
  const status=$('photo-generation-status'), preview=$('font-preview');
  let outlines={}, selected='', source, attaching=false;
  const targets=()=>[...new Set([...$('custom-chars').value.normalize('NFC')].filter(c=>!/[\p{C}\p{M}\s]/u.test(c)))];
  const editor=initPhotoEditor({
    ai,targets,selected:()=>selected,
    useMaterialReference(url){ai.useReference(url,'Lettering photo');setWorkspace('material');},
    onChange(next,character,replacing){
      const built=outlineFont(next);
      source=built;
      outlines=next;
      if(character)selected=character;
      if(replacing||text.disabled)text.value=Object.keys(next).slice(0,12).join('');
      text.disabled=$('font-export').disabled=false;
      render();
    }
  });

  function error(message){
    status.dataset.error='true';
    status.textContent=message;
  }
  input.onchange=()=>{
    const file=input.files[0];
    input.value='';
    if(!file)return;
    if(!isPhotoFile(file)||file.size>20*1024*1024)return error('Choose a PNG, JPEG or WebP up to 20 MB.');
    const photo=$('font-photo');
    if(photo.src)URL.revokeObjectURL(photo.src);
    photo.src=URL.createObjectURL(file);
    photo.hidden=false;
    editor.selectImage(file);
  };

  function draw(svg,value){
    const path=source.font.getPath(value,0,0,100,{kerning:false});
    const {x1,x2,y1,y2}=path.getBoundingBox();
    svg.setAttribute('viewBox',[x1-4,y1-4,x2-x1+8,y2-y1+8].join(' '));
    svg.querySelector('path').setAttribute('d',path.toPathData(2));
  }
  function showText(){
    const value=text.value.normalize('NFC').trim();
    const missing=[...new Set([...value].filter(c=>c!==' '&&!outlines[c]))];
    const valid=Boolean(value)&&!missing.length;
    $('font-scene').disabled=attaching||!valid;
    $('font-hint').textContent=missing.length?'Missing characters: '+missing.join(' ')+'. Add them to Characters to complete, then generate.':
      'Only available glyphs are exported. Download your OTF before leaving this page.';
    $('font-empty').hidden=valid;
    preview.toggleAttribute('hidden',!valid);
    if(valid)draw(preview,value);
  }
  function render(){
    grid.replaceChildren();
    for(const c of new Set([...Object.keys(outlines),...targets()])){
      const button=document.createElement('button');
      button.dataset.source=outlines[c]?.source||'missing';
      button.title=c+' · '+button.dataset.source;
      button.setAttribute('aria-pressed',String(selected===c));
      if(outlines[c]){
        const svg=preview.cloneNode(true);
        svg.removeAttribute('id');
        svg.removeAttribute('hidden');
        svg.setAttribute('aria-hidden','true');
        draw(svg,c);
        button.append(svg);
      }
      button.append(c);
      button.onclick=()=>{
        selected=c;
        grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        button.setAttribute('aria-pressed','true');
        editor.syncControls();
      };
      grid.append(button);
    }
    showText();
  }
  $('custom-chars').oninput=()=>{
    if(!source)return;
    if(!outlines[selected]&&!targets().includes(selected))selected=Object.keys(outlines)[0];
    render();
    editor.syncControls();
  };
  text.oninput=showText;
  function file(){
    return new File([source.font.toArrayBuffer()],source.name,{type:'font/otf'});
  }
  $('font-export').onclick=()=>{
    try{download(file(),source.name);}catch(e){error(e.message);}
  };
  $('font-scene').onclick=async()=>{
    attaching=true;
    $('font-scene').disabled=true;
    try{
      await attach(file(),text.value.normalize('NFC').trim());
      setWorkspace('scene');
    }catch(e){error(e.message);}
    finally{attaching=false;showText();}
  };
  editor.syncControls();
}
