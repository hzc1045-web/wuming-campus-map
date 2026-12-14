import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCampus } from './campus-scene.js?v=0.3.1';
import { createMapLabels } from './map-labels.js';

export function createScene(host, { onSelect, onMove, onLoss, compass }) {
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!context) throw Error('WebGL 2 unavailable');
  const renderer=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false; renderer.shadowMap.needsUpdate=true;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.05;
  const scene=new THREE.Scene();
  const sun=new THREE.DirectionalLight(0xfff5e7,1.95); sun.position.set(-125,220,85); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-220,right:220,top:220,bottom:-220,far:650}); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias=.045; sun.shadow.bias=-.0001;
  scene.add(new THREE.HemisphereLight(0xf3fbff,0x9eae84,1.5),sun);
  const campus=new THREE.Group(),{buildings,stats}=buildCampus(campus,renderer),anchors=new Map(buildings.map(({userData})=>[userData.item,userData.anchor])); scene.add(campus); host.append(canvas);
  const labels=createMapLabels(host,onSelect),camera=new THREE.PerspectiveCamera(36,1,1,3000),controls=new OrbitControls(camera,canvas);
  controls.enableDamping=true; controls.dampingFactor=.13; controls.autoRotateSpeed=.8; controls.minDistance=64; controls.maxPolarAngle=Math.PI*.445; controls.screenSpacePanning=false;
  let frame,previousTime,homeDistance,width,height,visibleLabels=0,mode='bird',atHome=true;
  let state={selected:null,filter:'all',labelsVisible:true};
  const projected=new THREE.Vector3();
  function project(place){const point=projected.copy(anchors.get(place)).project(camera);if(point.z < -1 || point.z > 1)return null;return{x:(1+point.x)*width/2,y:(1-point.y)*height/2};}
  function requestDraw(){if(!frame&&!host.hidden&&!document.hidden)frame=requestAnimationFrame(draw);}
  function draw(time){frame=0;if(host.hidden||!width||!height)return;controls.update(Math.min((time-(previousTime??time))/1000,.1));previousTime=time;if(controls.autoRotate)requestDraw();renderer.render(scene,camera);compass.style.transform='rotate('+ -controls.getAzimuthalAngle()+'rad)';visibleLabels=labels.layout({...state,project,zoomed:controls.getDistance()<homeDistance*.78});}
  controls.addEventListener('change',requestDraw); controls.addEventListener('start',()=>{atHome=false;onMove();}); document.addEventListener('visibilitychange',requestDraw);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();onLoss();});
  function direction(){return mode==='overhead'?new THREE.Vector3(0,1,.0001).normalize():new THREE.Vector3(0,1,.76).normalize();}
  function resize(){width=host.clientWidth;height=host.clientHeight;if(!width||!height)return;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height);const dir=direction(),tan=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),horizontal=193/(tan*camera.aspect)+108*dir.z,vertical=(108*dir.y+12*dir.z)/tan+108*dir.z,last=homeDistance;homeDistance=Math.max(horizontal,vertical)*1.045;controls.maxDistance=homeDistance*1.7;if(atHome)overview();else if(last)zoom(homeDistance/last);requestDraw();}
  function position(target,vector){controls.enableDamping=false;controls.update();controls.target.copy(target);camera.position.copy(target).add(vector);controls.update();controls.enableDamping=true;requestDraw();}
  function overview(){atHome=true;position(new THREE.Vector3(13,0,mode==='bird'?9:0),direction().multiplyScalar(homeDistance));}
  function focus(place){atHome=false;const target=anchors.get(place).clone();target.y*=.4;const vector=camera.position.clone().sub(controls.target),distance=Math.min(homeDistance*.52,Math.max(185,156/camera.aspect));position(target,vector.setLength(distance));}
  function setMode(next){mode=next;controls.enableRotate=mode==='bird';controls.mouseButtons.LEFT=mode==='bird'?THREE.MOUSE.ROTATE:THREE.MOUSE.PAN;controls.touches.ONE=mode==='bird'?THREE.TOUCH.ROTATE:THREE.TOUCH.PAN;atHome=true;resize();if(state.selected)focus(state.selected);}
  function zoom(factor){atHome=false;position(controls.target.clone(),camera.position.clone().sub(controls.target).multiplyScalar(factor));}
  const originals=new Map();
  function highlight(place){for(const[mesh,materials]of originals){materials.clone.dispose();mesh.material=materials.original;}originals.clear();const building=buildings.find(item=>item.userData.item===place);building?.traverse(mesh=>{if(!mesh.isMesh||!mesh.material.emissive)return;const original=mesh.material,clone=original.clone();clone.emissive.setHex(0x0a5546);mesh.material=clone;originals.set(mesh,{original,clone});});}
  function update(next){if(state.selected!==next.selected)highlight(next.selected);state=next;requestDraw();}
  function tour(active){controls.autoRotate=active;if(active)atHome=false;requestDraw();}
  let tap;const ray=new THREE.Raycaster();
  canvas.addEventListener('pointerdown',event=>{tap=event.isPrimary&&event.button===0?{x:event.clientX,y:event.clientY}:null;});
  canvas.addEventListener('pointermove',event=>{if(tap&&Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>6)tap=null;});
  canvas.addEventListener('pointercancel',()=>{tap=null;});
  canvas.addEventListener('pointerup',event=>{if(!tap||Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>6)return;tap=null;const{left,top}=canvas.getBoundingClientRect();ray.setFromCamera({x:2*(event.clientX-left)/width-1,y:1-2*(event.clientY-top)/height},camera);const hit=ray.intersectObjects(buildings,true)[0];if(hit)onSelect(hit.object.userData.item);});
  return{setMode,update,focus,overview,resize,zoom,tour,stats,get visibleLabels(){return visibleLabels;}};
}
