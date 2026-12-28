import {initPhotoEditor,isPhotoFile} from './photo-editor.js?v=fonts1';
import {outlineFont} from './photo-glyphs.js?v=photo2';
import {download} from './package.js?v=import-formats1';

const alphabet=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789');
export function setupPhotoFont(ai,save,openTexture){
  const $=id=>document.getElementById(id);
  const grid=$('photo-grid'),upload=$('font-upload');
  let outlines,selected='A',font;
  const editor=initPhotoEditor({
    ai,targets:()=>alphabet,selected:()=>selected,
    onChange(next,character){
      render(next,character);
      save();
    },
    useMaterialReference(image){
      ai.useReference(image,'Lettering photo');
      openTexture();
    }
  });

  function render(next,character){
    const built=outlineFont({' ':{advance:300,contours:[]},...next});
    font=built;
    outlines=next;
    selected=character??selected;
    const scroll=grid.scrollTop;
    grid.replaceChildren();
    for(const letter of new Set([...alphabet,...Object.keys(next)])){
      const button=document.createElement('button');
      button.type='button';
      button.setAttribute('aria-label',letter);
      button.setAttribute('aria-pressed',String(letter===selected));
      button.dataset.origin=next[letter]?.source??'missing';
      if(next[letter]){
        const canvas=document.createElement('canvas');
        canvas.width=canvas.height=88;
        canvas.style.width='44px';
        const glyph=font.font.charToGlyph(letter);
        const {x1,y1,x2,y2}=glyph.getBoundingBox();
        const size=76*font.font.unitsPerEm/Math.max(x2-x1,y2-y1,1);
        const scale=size/font.font.unitsPerEm;
        const path=glyph.getPath(44-(x1+x2)*scale/2,44+(y1+y2)*scale/2,size);
        path.fill='#e6f4ff';
        path.draw(canvas.getContext('2d'));
        button.append(canvas);
      }else button.textContent=letter;
      button.onclick=()=>{
        selected=letter;
        grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
        button.setAttribute('aria-pressed','true');
        editor.syncControls();
      };
      grid.append(button);
    }
    grid.scrollTop=scroll;
  }

  upload.onchange=()=>{
    const file=upload.files[0];
    upload.value='';
    if(!file)return;
    if(isPhotoFile(file))editor.selectImage(file);
    else{
      editor.clearSelection();
      $('photo-generation-status').textContent='Choose a PNG, JPEG or WebP photo.';
    }
  };
  $('photo-export').onclick=()=>{
    try{
      download(new Blob([font.font.toArrayBuffer()],{type:'font/otf'}),font.name);
    }catch(error){
      $('photo-generation-status').textContent=error.message;
    }
  };
  return {
    snapshot:()=>outlines,
    restore(value){
      if(!value||!Object.keys(value).length)return;
      render(value,Object.keys(value)[0]);
      editor.restore(value);
    }
  };
}
