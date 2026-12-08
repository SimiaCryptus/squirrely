import * as THREE from 'three';

/** Road rows, lane markings, goal trees / hollows (SPEC §16.2). Winter swaps the palette for snow (§13.4). */
export class RoadView {
  constructor(scene, road, tuning, modifiers = {}, palette) {
    this.winter = !!modifiers.winter;
    this.palette = palette;
    const r = palette.road;
    const colors = this.winter ? r.winter : r.row;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.groundMat = new THREE.MeshLambertMaterial({
      color: this.winter ? r.groundWinter : r.ground,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 300), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.05, road.zMin / 2);
    ground.receiveShadow = true;
    this.group.add(ground);

    this.rowMeshes = [];
    for (const row of road.rows) {
      const mat = new THREE.MeshLambertMaterial({ color: colors[row.type] });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(260, row.depth), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0, row.zCenter);
      m.receiveShadow = true;
      this.group.add(m);
      this.rowMeshes.push({ type: row.type, mat });
    }

    const dashes = [],
      solids = [];
    for (let i = 0; i < road.rows.length - 1; i++) {
      const a = road.rows[i],
        b = road.rows[i + 1],
        z = a.zMin;
      if (a.lane && b.lane) {
        if (a.lane.dir === b.lane.dir) dashes.push(z);
        else {
          solids.push({ z: z + 0.12, kind: 'center' });
          solids.push({ z: z - 0.12, kind: 'center' });
        }
      } else if (a.lane || b.lane) solids.push({ z, kind: 'edge' });
    }
    const nDash = 30;
    this.dashMat = new THREE.MeshBasicMaterial({ color: r.marking });
    const inst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(3, 0.15),
      this.dashMat,
      Math.max(1, dashes.length * nDash)
    );
    const dummy = new THREE.Object3D();
    let k = 0;
    for (const z of dashes)
      for (let j = 0; j < nDash; j++) {
        dummy.position.set(-130 + j * 9 + 1.5, 0.01, z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(k++, dummy.matrix);
      }
    inst.count = k;
    inst.frustumCulled = false;
    this.group.add(inst);

    this.centerLineMat = new THREE.MeshBasicMaterial({ color: r.centerLine });
    this.edgeLineMat = new THREE.MeshBasicMaterial({ color: r.marking });
    for (const s of solids) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(260, 0.02, 0.15),
        s.kind === 'center' ? this.centerLineMat : this.edgeLineMat
      );
      m.position.set(0, 0.01, s.z);
      this.group.add(m);
    }

    this.trunkMat = new THREE.MeshLambertMaterial({ color: r.trunk });
    this.crownMat = new THREE.MeshLambertMaterial({ color: this.winter ? r.crownWinter : r.crown });
    this.hollowMeshes = [];
    const goal = road.goalRow;
    if (goal) {
      for (const x of tuning.hollowXs) {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.6, 8), this.trunkMat);
        trunk.position.set(x, 1.3, goal.zCenter - 0.6);
        trunk.castShadow = true;
        const crown = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), this.crownMat);
        crown.position.set(x, 3.3, goal.zCenter - 0.6);
        crown.castShadow = true;
        const hole = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 10, 8),
          new THREE.MeshLambertMaterial({ color: r.hollowEmpty })
        );
        hole.position.set(x, 1.4, goal.zCenter + 0.05);
        this.group.add(trunk, crown, hole);
        this.hollowMeshes.push(hole);
      }
    }
  }

  setPalette(palette) {
    this.palette = palette;
    const r = palette.road;
    const colors = this.winter ? r.winter : r.row;
    this.groundMat.color.setHex(this.winter ? r.groundWinter : r.ground);
    for (const rm of this.rowMeshes) rm.mat.color.setHex(colors[rm.type]);
    this.dashMat.color.setHex(r.marking);
    this.centerLineMat.color.setHex(r.centerLine);
    this.edgeLineMat.color.setHex(r.marking);
    this.trunkMat.color.setHex(r.trunk);
    this.crownMat.color.setHex(this.winter ? r.crownWinter : r.crown);
  }

  update(world) {
    const r = this.palette.road;
    for (let i = 0; i < this.hollowMeshes.length; i++) {
      const h = world.hollows[i];
      this.hollowMeshes[i].material.color.setHex(h && h.filled ? r.hollowFilled : r.hollowEmpty);
    }
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material?.dispose) o.material.dispose();
    });
  }
}
