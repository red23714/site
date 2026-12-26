import * as T from './vendor/three/engine.js';

function release(root) {
  root.traverse(node => {
    node.geometry?.dispose();
    node.skeleton?.dispose();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (!material) continue;
      for (const value of Object.values(material)) {
        if (value?.isTexture) {
          value.source.data?.close?.();
          value.dispose();
        }
      }
      material.dispose();
    }
  });
}

async function movie(src, signal) {
  const clip = document.createElement('video');
  clip.playsInline = clip.muted = clip.loop = true;
  clip.preload = 'auto';
  clip.src = src;
  // Keep the inline video mounted behind the camera during playback on iOS.
  document.querySelector('#viewer').prepend(clip);
  signal.addEventListener('abort', () => {
    clip.pause();
    clip.removeAttribute('src');
    clip.load();
    clip.remove();
  }, {once:true});
  await clip.play();
  return new T.VideoTexture(clip);
}

export async function loadObject(spec, signal) {
  const root = new T.Group();
  const {size, type, src, position = [0,0,0], rotation = [0,0,0]} = spec;
  root.position.fromArray(position);
  root.rotation.set(...rotation.map(angle => angle * Math.PI / 180));
  let update = () => {};

  if (type === 'image' || type === 'video') {
    const texture = type === 'video' ? await movie(src,signal) : await new T.TextureLoader().loadAsync(src);
    const img = texture.image;
    const ratio = type === 'video' ? img.videoHeight / img.videoWidth : img.height / img.width;
    texture.colorSpace = T.SRGBColorSpace;
    const plane = new T.Mesh(new T.PlaneGeometry(size, size*ratio),
      new T.MeshBasicMaterial({map:texture, transparent:true, side:T.DoubleSide}));
    root.add(plane);
  } else {
    let model;
    if (type === 'model') {
      const gltf = await new T.GLTFLoader().loadAsync(src);
      model = gltf.scene;
      if (gltf.animations.length) {
        const mixer = new T.AnimationMixer(model);
        mixer.clipAction(gltf.animations[0]).play();
        update = dt => mixer.update(dt);
      }
    } else {
      const demo = await import('./demo.js');
      model = demo.create(type);
      let t = 0;
      update = dt => {
        t += dt;
        model.rotation.y = Math.sin(t * 1.4) * .42;
        model.rotation.x = type === 'car' ? .31 : .12;
        root.position.z = .04 + .025*Math.sin(t * 2.5);
      };
    }
    const bounds = new T.Box3().setFromObject(model);
    const extent = bounds.getSize(new T.Vector3());
    const longest = Math.max(extent.x, extent.y, extent.z);
    if (!longest) throw Error('Пустая модель');
    const holder = new T.Group();
    holder.scale.setScalar(size / longest);
    model.position.sub(bounds.getCenter(new T.Vector3()));
    holder.add(model);
    holder.position.z = extent.z / 2 * holder.scale.x;
    root.add(holder);
  }
  return {root, update, dispose:() => release(root)};
}
