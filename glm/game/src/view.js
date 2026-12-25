// The game is authored in a flat "lane" space and projected into the 3D world.
//
// Logical space:  x in units, centred on the screen (about -5..5 on a phone held upright)
//                 y in units, 0 = bottom of the screen, Hu = top of the screen
//                 d = view depth (distance along the camera axis)
// A thing that is "1 unit wide at depth d" keeps the same on-screen size at any depth,
// so game logic never needs to know about perspective.
import * as THREE from 'three';
import { DEG, clamp } from './util.js';

const PITCH = 9 * DEG;        // camera tilted this far down
const CAM_Y = 3.0;            // camera height above the fog
const HOVER = 0.5;            // the bat flies this high above the fog
const HU_REF = 21.65;         // logical height of a phone held upright (390 x 844)
const K = (2 * Math.tan(25 * DEG)) / HU_REF; // world units per logical unit, per unit of depth

const sinP = Math.sin(PITCH), cosP = Math.cos(PITCH);

// Solve where the camera has to sit so the bat skims the fog at its logical height.
const shipYRef = 0.135 * HU_REF;
const shipDepth = (CAM_Y - HOVER) / (sinP - (shipYRef - HU_REF / 2) * K * cosP);
const camDist = shipDepth * cosP + (shipYRef - HU_REF / 2) * K * shipDepth * sinP; // horizontal distance camera -> bat

export const view = {
  cam: null,
  Hu: HU_REF,
  Wu: 10,
  aspect: 0.46,
  Lx: 4.4,          // half-width the player may fly in
  shipY: shipYRef,  // logical height of the bat
  fogY: -6.0,       // the sea of fog is this far below the bat's flight plane, in world units
  shipDepth,
  loseLine: shipYRef + 2.0,
  pos: new THREE.Vector3(0, CAM_Y, camDist),
  fwd: new THREE.Vector3(0, -sinP, -cosP),
  up: new THREE.Vector3(0, cosP, -sinP),
  right: new THREE.Vector3(1, 0, 0),
  K,

  resize(w, h) {
    this.aspect = w / Math.max(1, h);
    this.Hu = Math.max(18, 10 / this.aspect);
    this.Wu = this.Hu * this.aspect;
    this.Lx = Math.min(this.Wu / 2 - 0.6, 6.2);
    this.shipY = 0.135 * this.Hu;
    this.loseLine = this.shipY + 2.0;
    const cam = this.cam;
    cam.aspect = this.aspect;
    cam.fov = (2 * Math.atan((this.Hu / 2) * K)) / DEG;
    cam.updateProjectionMatrix();
  },

  // Logical (x, y) at view depth d -> world position.
  toWorld(x, y, d, out) {
    const u = K * d;
    return out.set(
      this.pos.x + x * u,
      this.pos.y + (y - this.Hu / 2) * u * cosP - d * sinP,
      this.pos.z - (y - this.Hu / 2) * u * sinP - d * cosP
    );
  },

  // On-screen height of the fog surface that is `d` deep.
  groundY(d) {
    return this.Hu / 2 + (d * sinP - this.pos.y) / (cosP * K * d);
  },
};
