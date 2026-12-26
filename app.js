const $ = selector => document.querySelector(selector);
const button = $('#toggle');
const video = $('#feed');
const viewer = $('#viewer');
const state = $('#state');
const message = $('#message');
let session;

function stars() {
  const sky = $('#sky');
  let seed = 2612;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const total = Math.min(290, Math.round(innerWidth * innerHeight / 4500));
  for (let i=0; i<total; i++) {
    const x = rand()*100, y = rand()*100;
    if (y > 56 && y < 91 && Math.abs(50-x)*innerWidth/100 < 235) continue;
    const star = document.createElement('i');
    const spark = i % 9 === 0;
    if (spark) star.className = 'spark';
    star.style.cssText = `left:${x}%;top:${y}%;--size:${spark ? 5+rand()*11 : .9+rand()*1.8}px;
      opacity:${.2+rand()*.65};color:${['#c993ff','#9387ff','#f4beff','#fff'][i%4]};animation-delay:-${rand()*5}s`;
    sky.append(star);
  }
}
stars();

function notice(text = '') {
  message.textContent = text;
  message.hidden = !text;
}

function stopCamera(text = '') {
  const previous = session;
  session = null;
  previous?.abort();
  video.pause();
  video.srcObject = null;
  viewer.hidden = true;
  document.body.classList.remove('live','found','ready');
  state.textContent = 'Камера выключена';
  $('button span').textContent = 'Включить камеру';
  notice(text);
}

function tracked(found, info) {
  document.body.classList.add('ready');
  document.body.classList.toggle('found',found);
  state.textContent = found ? 'Карта найдена' : 'Наведи камеру на карту';
  notice(info);
}

const errors = {
  NotAllowedError: 'Разреши доступ к камере в настройках сайта в браузере и попробуй снова.',
  NotFoundError: 'Камера не найдена. Открой сайт на телефоне с камерой.',
  NotReadableError: 'Камера занята. Закрой другие приложения с камерой и попробуй снова.',
  AbortError: 'Камера отключилась. Попробуй включить её снова.'
};

async function start() {
  if (!window.isSecureContext || location.protocol === 'file:') {
    return notice('Для камеры открой сайт по HTTPS или через localhost.');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return notice('Открой сайт в Safari или Chrome с доступом к камере.');
  }
  session = new AbortController();
  const { signal } = session;
  const fail = text => { if (!signal.aborted) stopCamera(text); };
  notice();
  document.body.classList.add('live');
  state.textContent = 'Запрашиваем доступ…';
  $('button span').textContent = 'Выключить камеру';
  viewer.hidden = false;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio:false,
      video:{ facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:960} }
    });
    const close = () => stream.getTracks().forEach(track => track.stop());
    if (signal.aborted) return close();
    signal.addEventListener('abort',close,{once:true});
    stream.getVideoTracks()[0].addEventListener('ended',() => fail(errors.AbortError),{signal});
    video.srcObject = stream;
    video.muted = true;
    await video.play();
    if (signal.aborted) return;
    state.textContent = 'Загружаем карты…';
    const { run } = await import('./ar.js');
    if (!signal.aborted) await run({video,viewer,signal,tracked,fail});
  } catch (error) {
    if (signal.aborted) return;
    console.error(error);
    fail(errors[error.name] || 'Не удалось запустить AR. Проверь подключение и поддержку WebGL 2 в браузере.');
  }
}

button.addEventListener('click', () => session ? stopCamera() : start());
window.addEventListener('pagehide', () => stopCamera());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session) stopCamera();
});
