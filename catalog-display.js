/**
 * games/squirrely/catalog-display.js
 * Custom 3D catalog backdrop for Squirrely:
 * Multi-lane neon highway strips with personality-colored cars zipping by
 * and a nimble glowing squirrel/acorn hopping across lanes.
 */

export function createCatalogDisplay({ THREE, group }) {
  // Subtle highway lanes across the background
  const laneYs = [1.0, 2.3, 3.6, 4.9];
  const laneMat = new THREE.MeshBasicMaterial({
    color: 0x33415c,
    transparent: true,
    opacity: 0.28,
  });
  for (const ly of laneYs) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.08), laneMat);
    strip.position.set(0, ly - 0.35, -6.2);
    group.add(strip);
  }

  // Six driver personality colors (White, Yellow, Red, Blue, Green, Purple)
  const carColors = ['#f8fafc', '#ffd166', '#ff4d6d', '#4cc9f0', '#6ee76e', '#c77dff'];
  const bodyGeo = new THREE.BoxGeometry(1.15, 0.42, 0.56);
  const cabGeo = new THREE.BoxGeometry(0.62, 0.28, 0.48);
  const lightGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  const cars = [];
  for (let i = 0; i < 12; i++) {
    const laneIdx = i % laneYs.length;
    const dir = laneIdx % 2 === 0 ? 1 : -1;
    const col = new THREE.Color(carColors[i % carColors.length]);
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });

    const car = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, mat);
    const cab = new THREE.Mesh(cabGeo, mat);
    cab.position.set(-0.08 * dir, 0.32, 0);
    const headlight = new THREE.Mesh(lightGeo, headMat);
    headlight.position.set(0.58 * dir, 0.02, 0.16);
    const taillight = new THREE.Mesh(lightGeo, tailMat);
    taillight.position.set(-0.58 * dir, 0.02, 0.16);
    car.add(body, cab, headlight, taillight);

    const x = -11 + ((i * 2.3) % 22);
    const z = -5.0 - (laneIdx % 2) * 1.4;
    car.position.set(x, laneYs[laneIdx], z);
    car.userData = {
      dir,
      speed: 2.2 + (i % 4) * 0.9,
      baseY: laneYs[laneIdx],
    };
    group.add(car);
    cars.push(car);
  }

  // Nimble glowing squirrel orb dashing across the lanes
  const squirrel = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 14),
    new THREE.MeshStandardMaterial({
      color: 0xff9f1c,
      emissive: 0xff9f1c,
      emissiveIntensity: 0.85,
    })
  );
  squirrel.position.set(0, 1.0, -4.6);
  group.add(squirrel);

  return {
    update(dt, t) {
      for (const car of cars) {
        car.position.x += car.userData.dir * car.userData.speed * dt;
        if (car.position.x > 12.5) car.position.x = -12.5;
        if (car.position.x < -12.5) car.position.x = 12.5;
        car.position.y = car.userData.baseY + Math.sin(t * 14 + car.position.x) * 0.02;
      }
      // Squirrel hops from bottom lane to top lane in playful arcs
      const cycle = (t * 0.45) % 1;
      squirrel.position.y = 0.6 + cycle * 4.8 + Math.abs(Math.sin(t * 7.5)) * 0.35;
      squirrel.position.x = Math.sin(t * 1.1) * 4.8;
    },
  };
}
