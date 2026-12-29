(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('ipaDemo'), video = byId('demoVideo');
  const seek = byId('demoSeek'), status = byId('demoStatus');
  const icons = {
    '播放': 'M6 4L19 12L6 20Z',
    '暂停': 'M8 5V19M16 5V19',
    '重播': 'M4 10A8 8 0 1 1 5 17M4 4V10H10'
  };
  let symbol, session = 0;
  function action(label) {
    byId('demoIcon').setAttribute('d', icons[label]);
    byId('demoAction').textContent = label;
  }
  let fallbackPlayer;
  function loadPlayer() {
    if (!fallbackPlayer) {
      fallbackPlayer = new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.src = './audio/ipa-uk.js?v=8';
        script.onload = () => resolve(ukPlayer);
        script.onerror = () => { fallbackPlayer = null; reject(new Error('Audio unavailable')); };
        document.head.append(script);
      });
    }
    return fallbackPlayer;
  }
  function audioOnly() {
    if (!dialog.open || seek.disabled) return;
    seek.disabled = true;
    const token = session;
    status.textContent = '视频暂时无法加载，已切换到发音录音。';
    action('重播');
    loadPlayer().then(player => {
      if (session === token && seek.disabled) return player.play(symbol, 1);
    }).catch(() => {
      if (session === token) status.textContent = '暂时无法播放，请检查网络后重试。';
    });
  }
  function play() {
    const token = session;
    video.play().catch(error => {
      if (token !== session || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        status.textContent = '点播放观看演示。';
        action('播放');
      } else audioOnly();
    });
  }
  function toggle() {
    if (seek.disabled) {
      if (typeof ukPlayer !== "undefined") ukPlayer.stop();
      seek.disabled = false;
      video.load();
    }
    if (video.paused) play();
    else video.pause();
  }
  function openDemo([ipa, file, example, tip]) {
    session++;
    symbol = ipa;
    byId('demoSymbol').textContent = '/' + ipa + '/';
    byId('demoExample').textContent = example;
    byId('demoTip').textContent = tip;
    video.setAttribute('aria-label', '/' + ipa + '/ 正面口型和侧面舌位演示');
    status.textContent = '';
    seek.value = 0;
    seek.disabled = false;
    video.src = 'ipa-video/' + file + '.mp4';
    dialog.showModal();
    dialog.scrollTop = 0;
    play();
  }
  function stop() {
    session++;
    if (typeof ukPlayer !== "undefined") ukPlayer.stop();
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (dialog.open) dialog.close();
  }
  video.onplaying = () => { status.textContent = ''; action('暂停'); };
  video.onpause = () => action(video.ended ? '重播' : '播放');
  video.onended = () => action('重播');
  video.onloadedmetadata = () => {
    seek.max = video.duration;
    byId('demoTime').textContent = '0:0' + Math.round(video.duration);
  };
  video.ontimeupdate = () => { seek.value = video.currentTime; };
  seek.oninput = () => { video.currentTime = Number(seek.value); };
  video.onclick = byId('demoPlay').onclick = toggle;
  byId('demoClose').onclick = stop;
  dialog.oncancel = e => { e.preventDefault(); stop(); };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) stop();
  };
  window.addEventListener('pagehide', stop);
  ipaGuide.forEach((item, i) => {
    const group = i < 24 ? 'consonant' : i < 31 ? 'shortVowel' : i < 36 ? 'longVowel' : 'diphthong';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '/' + item[0] + '/';
    button.title = '观看 ' + button.textContent + ' 发音演示';
    button.setAttribute('aria-haspopup', 'dialog');
    button.onclick = () => openDemo(item);
    byId(group + 'Inventory').append(button);
  });
})();
