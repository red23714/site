import { Controller } from './vendor/mindar/mindar-image.prod.js';
import { i8 as backend } from './vendor/mindar/controller-mGt1s8dJ.js';
import * as T from './vendor/three/engine.js';
import { loadObject } from './objects.js';

// MindAR 1.2.5 stops its worker but retains GPU buffers. Let any pending
// worker message finish before freeing the tensors held by this session.
function releaseTracker(controller) {
  const {tracker, cropDetector, inputLoader} = controller;
  let timeout;
  function dispose() {
    clearTimeout(timeout);
    controller.onUpdate = null;
    controller.dispose();
    controller.worker.terminate();
    if (tracker) {
      for (const list of [tracker.featurePointsListT, tracker.imagePixelsListT, tracker.imagePropertiesListT]) {
        list.forEach(tensor => tensor.dispose());
      }
    }
    for (const cache of Object.values(cropDetector.detector.tensorCaches)) {
      Object.values(cache).forEach(tensor => tensor.dispose());
    }
    backend().disposeData(inputLoader.tempPixelHandle.dataId);
  }
  if (!controller.processingVideo) return dispose();
  controller.stopProcessVideo();
  controller.onUpdate = event => {
    if (event.type === 'processDone') dispose();
  };
  timeout = setTimeout(dispose, 1000);
}

async function fetchFile(path, signal) {
  const response = await fetch(path, {signal, cache:'no-cache'});
  if (!response.ok) throw Error(path + ' — HTTP ' + response.status);
  return response;
}

export async function run({video, viewer, signal, tracked, fail}) {
  const deck = await (await fetchFile('./deck/cards.json', signal)).json();
  const data = await (await fetchFile(deck.targets, signal)).arrayBuffer();
  if (signal.aborted) return;

  const renderer = new T.WebGLRenderer({alpha:true, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  viewer.append(renderer.domElement);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera();
  const light = new T.DirectionalLight(0xfff5ec, 2.4);
  light.position.set(-3,4,5);
  const rim = new T.DirectionalLight(0xff9aff, 2);
  rim.position.set(2,1,-2);
  scene.add(light, rim, new T.HemisphereLight(0xfffaff,0xc0adff,1.8));

  const anchor = new T.Group();
  anchor.matrixAutoUpdate = false;
  anchor.visible = false;
  scene.add(anchor);

  let controller, frame, lastTime, active = -1, object, pending, lastFrame;
  function clear() {
    pending?.abort();
    object?.dispose();
    anchor.clear();
    anchor.visible = false;
    object = null;
    active = -1;
  }
  signal.addEventListener('abort', () => {
    clear();
    cancelAnimationFrame(frame);
    renderer.dispose();
    renderer.domElement.remove();
    renderer.forceContextLoss();
    if (controller) releaseTracker(controller);
  }, {once:true});
  renderer.domElement.addEventListener('webglcontextlost', () => {
    fail('Браузер остановил графику. Попробуй включить камеру снова.');
  }, {signal});

  async function show(index) {
    clear();
    active = index;
    pending = new AbortController();
    const request = pending.signal;
    tracked(true, 'Загружаем объект…');
    try {
      const result = await loadObject(deck.cards[index], request);
      if (request.aborted) return result.dispose();
      object = result;
      anchor.add(result.root);
      anchor.visible = true;
      tracked(true);
    } catch (error) {
      if (request.aborted) return;
      console.error(error);
      tracked(true,'Не удалось открыть объект карты. Убери карту и попробуй снова.');
    }
  }

  const scale = Math.min(1, 1280 / Math.max(video.videoWidth,video.videoHeight));
  const width = Math.round(video.videoWidth * scale);
  const height = Math.round(video.videoHeight * scale);
  if (!width || !height) throw Error('Нет изображения с камеры');

  function update({type, targetIndex, worldMatrix}) {
    if (signal.aborted) return;
    if (type === 'processDone') {
      lastFrame = performance.now();
      return;
    }
    if (type !== 'updateMatrix') return;
    if (!worldMatrix) {
      if (active === targetIndex) {
        clear();
        tracked(false);
      }
      return;
    }
    // A previous target can still be within its miss tolerance during a switch.
    if (!controller.trackingStates[targetIndex].isTracking || !worldMatrix.every(Number.isFinite)) return;
    if (active !== targetIndex) show(targetIndex);
    anchor.matrix.fromArray(worldMatrix).multiply(origins[targetIndex]);
    anchor.matrixWorldNeedsUpdate = true;
  }
  controller = new Controller({
    inputWidth:width, inputHeight:height, maxTrack:1,
    warmupTolerance:2, missTolerance:5, filterMinCF:0.001, filterBeta:10,
    onUpdate:update
  });
  controller.worker.addEventListener('error', () => fail('Ошибка распознавания. Перезапусти камеру.'), {signal});
  const {dimensions} = controller.addImageTargetsFromBuffer(data);
  if (!dimensions.length || dimensions.length !== deck.cards.length) throw Error('Проверьте сборку карт');
  // One world unit equals the width of the print. Center the origin on its face.
  const origins = dimensions.map(([w,h]) => new T.Matrix4().makeScale(w,w,w).setPosition(w/2,h/2,0));
  const projection = controller.getProjectionMatrix();
  function resize() {
    const rotated = (video.videoWidth > video.videoHeight) !== (width > height);
    video.width = rotated ? height : width;
    video.height = rotated ? width : height;
    const w = viewer.clientWidth, h = viewer.clientHeight;
    if (!w || !h) return;
    // Match the exact center crop of the camera's CSS object-fit: cover.
    const cover = Math.max(w / video.width, h / video.height);
    camera.fov = 2 * Math.atan(h / (height * projection[5] * cover)) * 180 / Math.PI;
    camera.aspect = w/h;
    camera.near = projection[14]/(projection[10]-1);
    camera.far = projection[14]/(projection[10]+1);
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
  }
  window.addEventListener('resize',resize,{signal});
  video.addEventListener('resize',resize,{signal});
  resize();
  controller.dummyRun(video);
  lastFrame = performance.now();
  tracked(false);
  controller.processVideo(video);

  function render(now) {
    if (signal.aborted) return;
    if (now - lastFrame > 20000) return fail('Распознавание остановилось. Включи камеру снова.');
    if (object) object.update(Math.min((now - lastTime)/1000 || 0, .1));
    lastTime = now;
    renderer.render(scene,camera);
    frame = requestAnimationFrame(render);
  }
  frame = requestAnimationFrame(render);
}
