const button=document.getElementById('install-app');
const help=document.getElementById('install-help');
const standalone=matchMedia('(display-mode: standalone)');
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
let promptEvent;

function updateInstallButton() {
  button.hidden=standalone.matches || navigator.standalone ||
    !(promptEvent || apple || matchMedia('(pointer:coarse)').matches);
}

window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  promptEvent=event;
  updateInstallButton();
});
window.addEventListener('appinstalled',()=>{promptEvent=null; button.hidden=true;});
standalone.addEventListener('change',updateInstallButton);
button.addEventListener('click',async()=>{
  if (!promptEvent) {
    document.getElementById('install-steps').textContent=apple
      ? 'In Safari, tap Share, then Add to Home Screen. Turn on Open as Web App and tap Add.'
      : 'Open this page in Chrome. In the browser menu, choose Add to Home screen, then Install.';
    help.showModal();
    return;
  }
  const event=promptEvent;
  promptEvent=null;
  await event.prompt();
  if ((await event.userChoice).outcome==='accepted') button.hidden=true;
  else updateInstallButton();
});
updateInstallButton();

if ('serviceWorker' in navigator) {
  const worker=document.documentElement.dataset.account?'./studio-sw.js':'./sw.js';
  navigator.serviceWorker.register(worker).catch(console.warn);
}
