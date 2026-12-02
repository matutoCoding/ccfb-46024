// 共享 3D 预览器：壶身+配件装配、泥坯/烧成材质、灯光调节、水位面
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Accessory, Clay, PotDesign } from '../types';
import {
  buildBodyShell,
  buildDense,
  buildHandle,
  buildKnob,
  buildLid,
  buildSpout,
} from './mesh';

export interface ViewerLight {
  ambient: number;
  key: number;
  rim: number;
}

export class PotViewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private potGroup = new THREE.Group();
  private material: THREE.MeshPhysicalMaterial;
  private ambient: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private waterMesh?: THREE.Mesh;
  private raf = 0;
  private framed = false;

  /** 重置自动取景（下一次 rebuild 重新框选） */
  resetFrame() {
    this.framed = false;
  }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 5000);
    this.camera.position.set(190, 130, 220);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 55, 0);

    this.scene.background = new THREE.Color('#f3efe8');
    this.ambient = new THREE.AmbientLight('#ffffff', 0.7);
    this.keyLight = new THREE.DirectionalLight('#fff4e0', 1.2);
    this.keyLight.position.set(160, 220, 120);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.rimLight = new THREE.DirectionalLight('#dce8ff', 0.5);
    this.rimLight.position.set(-150, 90, -160);
    this.scene.add(this.ambient, this.keyLight, this.rimLight);

    const grid = new THREE.GridHelper(320, 16, '#c9bfae', '#e2dccd');
    grid.position.y = -0.5;
    this.scene.add(grid);

    this.material = new THREE.MeshPhysicalMaterial({
      color: '#8a5a44',
      roughness: 0.45,
      metalness: 0.02,
      clearcoat: 0.4,
      clearcoatRoughness: 0.4,
      side: THREE.DoubleSide,
    });
    this.scene.add(this.potGroup);
    this.loop();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  resize() {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setLight(v: ViewerLight) {
    this.ambient.intensity = v.ambient;
    this.keyLight.intensity = v.key;
    this.rimLight.intensity = v.rim;
  }

  /** fired=true 用烧成材质，否则泥坯材质 */
  setClay(clay: Clay | undefined, fired: boolean) {
    if (!clay) {
      this.material.color.set('#8a5a44');
      return;
    }
    this.material.color.set(fired ? clay.firedColor : clay.rawColor);
    if (fired) {
      this.material.roughness = clay.roughness;
      this.material.metalness = clay.metalness;
      this.material.clearcoat = clay.clearcoat;
      this.material.clearcoatRoughness = clay.clearcoatRoughness;
    } else {
      this.material.roughness = 0.85;
      this.material.metalness = 0;
      this.material.clearcoat = 0.05;
      this.material.clearcoatRoughness = 0.9;
    }
    this.material.needsUpdate = true;
  }

  private clearPot() {
    this.potGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
    this.potGroup.clear();
    this.waterMesh = undefined;
  }

  private addMesh(geom: THREE.BufferGeometry) {
    const mesh = new THREE.Mesh(geom, this.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.potGroup.add(mesh);
  }

  rebuild(design: PotDesign, accessories: Accessory[], showWater: boolean, waterY: number) {
    this.clearPot();
    const dense = buildDense(design.profile, design.wallThickness);
    this.addMesh(buildBodyShell(dense));

    const byId = new Map(accessories.map((a) => [a.id, a]));
    const spout = design.spoutId ? byId.get(design.spoutId) : undefined;
    const handle = design.handleId ? byId.get(design.handleId) : undefined;
    const lid = design.lidId ? byId.get(design.lidId) : undefined;
    const knob = design.knobId ? byId.get(design.knobId) : undefined;

    if (spout) this.addMesh(buildSpout(spout, dense));
    if (handle) this.addMesh(buildHandle(handle, dense));
    if (lid) this.addMesh(buildLid(lid, dense));
    if (knob) this.addMesh(buildKnob(knob, lid));

    if (showWater && waterY > dense.inner.floorY) {
      const r = Math.max(2, THREE.MathUtils.lerp(
        dense.inner.floorR,
        dense.outer[dense.outer.length - 1].r,
        0.5,
      ));
      const g = new THREE.CylinderGeometry(r, r, 0.8, 64);
      g.translate(0, waterY, 0);
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#5b8fb9',
        transparent: true,
        opacity: 0.45,
        roughness: 0.1,
        transmission: 0.3,
      });
      this.waterMesh = new THREE.Mesh(g, mat);
      this.potGroup.add(this.waterMesh);
    }

    if (!this.framed) {
      const maxR = Math.max(...design.profile.map((p) => p.r));
      const maxY = design.profile[design.profile.length - 1].y;
      this.controls.target.set(0, maxY * 0.45, 0);
      const dist = Math.max(220, maxR * 4.2);
      this.camera.position.set(dist * 0.85, maxY * 1.1, dist);
      this.framed = true;
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.clearPot();
    this.material.dispose();
    this.renderer.dispose();
  }
}
