import * as THREE from 'three';
import { CameraRig } from './cameraRig.js';
import { RoadView } from './roadView.js';
import { VehicleView } from './vehicleView.js';
import { PlayerView } from './playerView.js';
import { ItemView } from './itemView.js';
import { GRAPHICS_DEFAULTS } from '../core/settings.js';
import { buildScenePalette } from '../color/scenePalette.js';
import { defaultTheme } from '../../themes.js';

/** three.js setup, lighting, resize, graphics settings; owns the road/vehicle/player views (SPEC §16). */
export class Renderer {
  constructor(canvas, tuning, palette = buildScenePalette(defaultTheme)) {
    this.tuning = tuning;
    this.palette = palette;
    this.graphics = { ...GRAPHICS_DEFAULTS };
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.palette.sky.day);
    this.scene.fog = new THREE.FogExp2(this.palette.sky.day, tuning.camera.fog);

    this.camera = new THREE.PerspectiveCamera(tuning.camera.fov, 1, 0.5, 500);
    this.rig = new CameraRig(this.camera, tuning);

    this.hemi = new THREE.HemisphereLight(
      this.palette.lights.hemiSky,
      this.palette.lights.hemiGround,
      0.7
    );
    this.sun = new THREE.DirectionalLight(this.palette.lights.sunDay, 0.95);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -50;
    sc.right = 50;
    sc.top = 35;
    sc.bottom = -35;
    sc.near = 1;
    sc.far = 160;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.worldRoot = new THREE.Group();
    this.worldRoot.name = 'squirrely-world';
    this.scene.add(this.worldRoot);

    this.vehicles = new VehicleView(this.worldRoot, this.palette);
    this.player = new PlayerView(this.worldRoot, this.palette);
    this.items = new ItemView(this.worldRoot, this.palette);
    this.roadView = null;
    this.world = null;
    this.time = 0;
    this.xrActive = false;
    this.xrUpdater = null;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setPalette(palette) {
    this.palette = palette;
    this.hemi.color.setHex(palette.lights.hemiSky);
    this.hemi.groundColor.setHex(palette.lights.hemiGround);
    this.vehicles.setPalette(palette);
    this.player.setPalette(palette);
    this.items.setPalette(palette);
    if (this.roadView) this.roadView.setPalette(palette);
    this._applyAtmosphere();
    if (!this.world) {
      this.gl.render(this.scene, this.camera);
    }
  }

  _applyAtmosphere() {
    const mods = this.world?.modifiers || {};
    const sky = mods.night
      ? this.palette.sky.night
      : mods.winter
        ? this.palette.sky.winter
        : mods.rain
          ? this.palette.sky.rain
          : this.palette.sky.day;
    if (this.scene.background && typeof this.scene.background.setHex === 'function') {
      this.scene.background.setHex(sky);
    }
    this.scene.fog.color.setHex(sky);
    this.scene.fog.density = this.tuning.camera.fog * (mods.rain ? 1.8 : mods.winter ? 1.3 : 1);
    this.hemi.intensity = mods.night ? 0.22 : mods.rain ? 0.55 : mods.winter ? 0.85 : 0.7;
    this.sun.intensity = mods.night ? 0.25 : mods.rain ? 0.5 : mods.winter ? 0.7 : 0.95;
    this.sun.color.setHex(
      mods.night
        ? this.palette.lights.sunNight
        : mods.winter
          ? this.palette.lights.sunWinter
          : this.palette.lights.sunDay
    );
  }

  resize() {
    const w = window.innerWidth,
      h = window.innerHeight;
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Graphics settings (§17.4): shadows, resolution, shake, camera mode. Safe to call at any time. */
  applyGraphics(g) {
    this.graphics = g;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, g.pixelRatio));
    if (this.gl.shadowMap.enabled !== !!g.shadows) {
      this.gl.shadowMap.enabled = !!g.shadows;
      this.scene.traverse((o) => {
        if (o.material) o.material.needsUpdate = true;
      });
    }
    this.rig.shakeEnabled = !!g.shake;
    if (this.world) this.rig.setup(this.world.road);
    this.setFirstPerson(!!g.firstPerson);
  }

  /** 1st-Squirrel view (§16.7): first-person rig, wide lens, close near plane, and no squirrel in shot. */
  setFirstPerson(on) {
    this.graphics.firstPerson = on;
    if (this.world?.classic) {
      this.setClassicCamera(true);
      return;
    }
    this.rig.mode = on ? 'first' : 'top';
    this.camera.fov = on ? this.graphics.fpFov : this.tuning.camera.fov;
    this.camera.near = on ? 0.05 : 0.5;
    this.camera.updateProjectionMatrix();
    this.player.hidden = on;
    if (this.world) this.rig.snap(this.world.player.x, this.world.player.facing);
  }

  /** Classic Frogger-style locked top-down 2D lane view. */
  setClassicCamera(on) {
    if (on) {
      this.rig.mode = 'classic';
      this.camera.fov = this.tuning.camera.fov;
      this.camera.near = 0.5;
      this.camera.updateProjectionMatrix();
      this.player.hidden = false;
      if (this.world) this.rig.setup(this.world.road);
    } else {
      this.setFirstPerson(!!this.graphics.firstPerson);
    }
  }

  setWorld(world) {
    this.world = world;
    const mods = world.modifiers;
    if (this.roadView) this.roadView.dispose(this.worldRoot);
    this.roadView = new RoadView(this.worldRoot, world.road, this.tuning, mods, this.palette);
    this.rig.setup(world.road);
    this.setClassicCamera(Boolean(world.classic));
    this.rig.snap(world.player.x, world.player.facing);

    this._applyAtmosphere();
    this.vehicles.night = !!mods.night;
  }

  shake(amount) {
    this.rig.shake(amount);
  }

  render(world, alpha, dt) {
    this.time += dt;
    if (!this.xrActive) {
      this.rig.update(world.player, alpha, dt);
    }
    if (this.xrUpdater) this.xrUpdater(dt);
    const cx = this.rig.camX,
      lz = this.rig.lookZ;
    this.sun.position.set(cx + 25, 45, lz + 15);
    this.sun.target.position.set(cx, 0, lz);
    if (this.roadView) this.roadView.update(world);
    this.vehicles.update(world, alpha, this.time);
    this.items.update(world, this.time);
    this.player.update(world.player, alpha, this.time);
    this.gl.render(this.scene, this.camera);
  }
}
