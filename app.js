(()=>{
 if(navigator.userAgent.includes('YoumiAndroid/')) return;
 if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.warn);
 const button=document.getElementById('installYoumi');
 if(!button||matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
 let prompt;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e});
 window.addEventListener('appinstalled',()=>button.hidden=true);
 button.hidden=false;
 button.onclick=async()=>{
  if(prompt){const p=prompt;prompt=null;await p.prompt();return}
  const hint=document.getElementById('installHint');
  hint.textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'用 Safari 打开，轻点「分享」，选择「添加到主屏幕」。':'在 Chrome 或 Edge 菜单中选择「安装优米音标」或「添加到主屏幕」。Mac 的 Safari 可用「文件 → 添加到程序坞」。';
  hint.hidden=!hint.hidden;
 };
})();
