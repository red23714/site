// The demo deck is used only while cards/ has no card folders.
import * as T from './vendor/three/engine.js';

const pink = 0xff81ba, rose = 0xf33487, dark = 0x24172f, gold = 0xffb534;
function part(parent, geometry, color, x,y,z, metalness = .08) {
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({color, roughness:.28, metalness}));
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}
function oval(parent, color, x,y,z, w,h,d) {
  const mesh = part(parent,new T.SphereGeometry(1,32,20),color,x,y,z);
  mesh.scale.set(w,h,d);
  return mesh;
}
function star(group,x,y,z,s) {
  const shape = new T.Shape();
  shape.moveTo(0,1);
  shape.quadraticCurveTo(.12,.12,.8,0);
  shape.quadraticCurveTo(.12,-.12,0,-1);
  shape.quadraticCurveTo(-.12,-.12,-.8,0);
  shape.quadraticCurveTo(-.12,.12,0,1);
  const mesh = part(group,new T.ExtrudeGeometry(shape, {
    depth:.14, bevelThickness:.09, bevelSize:.05, bevelSegments:3
  }),gold,x,y,z,.28);
  mesh.scale.setScalar(s);
}
function car(group) {
  const body = new T.Group();
  group.add(body);
  body.rotation.y = -.65;
  oval(body,pink,0,-.09,0,1,.32,.49);
  oval(body,pink,.08,.08,0,.62,.49,.42);
  oval(body,0x542a74,.08,.095,0,.635,.43,.438);
  oval(body,pink,.07,.485,0,.35,.075,.29);
  for (const side of [-1,1]) {
    oval(body,pink,.13,.28,side*.398,.044,.23,.033);
    oval(body,pink,-.34,.235,side*.45,.09,.055,.066);
    oval(body,0xffeee0,-.82,-.054,side*.238,.132,.11,.095);
    oval(body,rose,.87,-.085,side*.206,.086,.084,.085);
    oval(body,gold,.31,.108,side*.394,.079,.021,.022);
    for (const x of [-.6,.6]) {
      const z = side*.414;
      oval(body,pink,x,-.18,z,.328,.271,.162);
      part(body,new T.TorusGeometry(.181,.078,16,40),dark,x,-.24,z+side*.074);
      part(body,new T.CylinderGeometry(.152,.152,.11,32),0xfedbeb,x,-.24,z+side*.08).rotation.x = Math.PI/2;
      oval(body,rose,x,-.24,z+side*.141,.073,.073,.028);
    }
  }
  oval(body,dark,-.974,-.15,0,.035,.044,.22);
  star(group,.76,.58,0,.145);
  star(group,-.86,.34,0,.106);
}
function heart(group) {
  const shape = new T.Shape();
  shape.moveTo(0,.39);
  shape.bezierCurveTo(-.36,1,-1.2,.26,0,-.62);
  shape.bezierCurveTo(1.2,.26,.36,1,0,.39);
  const gem = part(group,new T.ExtrudeGeometry(shape,{
    depth:.16, bevelThickness:.13, bevelSize:.092, bevelSegments:8, curveSegments:48
  }),rose,0,0,-.08);
  gem.rotation.z = -.13;
  oval(group,0xffd5ec,-.396,.47,.194,.115,.044,.025).rotation.z = .5;
  oval(group,0xffd5ec,-.52,.34,.19,.04,.04,.024);
  const crown = new T.Group();
  crown.position.set(.13,.73,0);
  crown.rotation.z = -.2;
  group.add(crown);
  part(crown,new T.CylinderGeometry(.23,.18,.12,24),gold,0,0,0,.32);
  for (let i=0; i<6; i++) {
    const angle = Math.PI*i/3;
    const x = .18*Math.cos(angle), z = .18*Math.sin(angle);
    part(crown,new T.CylinderGeometry(.018,.105,.17,12), gold,x,.115,z,.32);
    oval(crown,0xffdf7c,x,.21,z,.037,.037,.037);
  }
  star(group,-.76,.56,.05,.13);
  star(group,.79,-.08,.12,.16);
  star(group,-.54,-.48,.08,.076);
}
export function create(type) {
  const group = new T.Group();
  if (type === 'car') car(group);
  else heart(group);
  return group;
}
