// Núcleo galáctico: um passe de tela cheia que integra os raios de luz ao redor do buraco negro
// (métrica de Schwarzschild) e assume a cena quando a nave mergulha no centro de uma galáxia.
import * as THREE from 'three';
import { describe } from '../universe/galaxy.js';
import { nucVert, nucFrag } from './glsl.js';
import { JET_COLOR } from './galaxies.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const DISK_OUT = 15;

export class Nucleus {
  constructor(scene) {
    const val = (value) => ({ value });
    this.mat = new THREE.ShaderMaterial({
      vertexShader: nucVert, fragmentShader: nucFrag, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uInv: val(new THREE.Matrix3()), uTan: val(new THREE.Vector2()), uCam: val(new THREE.Vector3()), uFade: val(0), uTime: val(0),
        uRin: val(3), uRout: val(DISK_OUT), uTemp: val(5000), uDiskI: val(1), uJet: val(0), uGlow: val(0), uPx: val(1), uSeed: val(0), uHole: val(1),
        cCore: val(new THREE.Vector3()), cDisk: val(new THREE.Vector3()), cArm: val(new THREE.Vector3()), cJet: val(new THREE.Vector3(...JET_COLOR)) },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; this.mesh.visible = false; this.shown = 0;
    scene.add(this.mesh);
  }

  /** Quanto o céu curvado pelo buraco negro substitui a cena (0..1), conforme a distância em raios de Schwarzschild. */
  static fadeAt(d, rs) { const x = clamp((4 - Math.log10(d / rs)) / 0.9); return x * x * (3 - 2 * x); }

  update(near, camera, { px, time }) {
    const fade = near && !describe(near.g).bh.none ? Nucleus.fadeAt(near.d, describe(near.g).bh.rs) : 0;
    this.shown = fade; this.mesh.visible = fade > 0.001;
    if (!this.mesh.visible) return null;
    this.dress(near.g, near.rel, camera, { px, time }); this.mat.uniforms.uFade.value = fade;
    return { id: near.g.id, fade };
  }

  /** Prepara o desenho de um buraco negro central. rel: vetor câmera->centro, em anos-luz. */
  dress(g, rel, camera, { px, time }) {
    const u = this.mat.uniforms, bh = describe(g).bh;
    if (this.id !== g.id) {
      this.id = g.id;
      this.rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...g.quat)));
      this.inv = this.rot.clone().transpose();
      const power = clamp((Math.log10(bh.edd) + 8) / 8);
      u.uRin.value = Math.max(1.75, bh.iscoRs);
      u.uTemp.value = 3300 + 11000 * power ** 1.6 + (g.seed % 1000) * 1.2;
      u.uDiskI.value = 0.55 + 1.15 * power; u.uGlow.value = 0.25 + 2.4 * power ** 2;
      u.uJet.value = bh.jets ? 0.5 + 0.7 * power : 0; u.uSeed.value = (g.seed % 613) * 0.21; u.uHole.value = bh.none ? 0 : 1;
      u.cCore.value.set(...g.colors.core); u.cDisk.value.set(...g.colors.disk); u.cArm.value.set(...g.colors.arm);
    }
    u.uCam.value.set(-rel[0] / bh.rs, -rel[1] / bh.rs, -rel[2] / bh.rs).applyMatrix3(this.inv);
    u.uInv.value.copy(this.inv).multiply(new THREE.Matrix3().setFromMatrix4(camera.matrixWorld));
    const t = Math.tan(camera.fov * Math.PI / 360);
    u.uTan.value.set(t * camera.aspect, t); u.uPx.value = px; u.uTime.value = time % 5714.2857;
  }
}
