import * as T from "three";

// A radial tint above the farm's ground surface follows the fixture's existing transform.
export function addGroundGlow(parent, { radius, depth = radius, z = 0, color, strength }) {
  const segments = 24;
  const rings = [[0, 1], [.42, .68], [.76, .22], [1, 0]];
  const positions = [], colors = [], indices = [];
  for (const [distance, alpha] of rings) {
    for (let i = 0; i < segments; i++) {
      const angle = i / segments * Math.PI * 2;
      positions.push(radius * distance * Math.cos(angle), 0, depth * distance * Math.sin(angle));
      colors.push(1, 1, 1, alpha * strength);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = r * segments + i, b = r * segments + (i + 1) % segments;
      indices.push(a, b, a + segments, b, b + segments, a + segments);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  const material = new T.MeshBasicMaterial({
    color, vertexColors: true, transparent: true, opacity: 0, depthWrite: false,
    blending: T.AdditiveBlending, toneMapped: false,
  });
  const glow = new T.Mesh(geometry, material);
  glow.position.set(0, (.285 - parent.position.y) / parent.scale.y, z);
  glow.userData.groundGlow = true;
  glow.visible = false;
  glow.raycast = () => {};
  parent.add(glow);
}

export function createLampTint(source, color, strength) {
  const material = source.clone();
  material.onBeforeCompile = source.onBeforeCompile;
  material.emissive.set(color);
  material.emissiveIntensity = 0;
  material.userData.lampTint = strength;
  return material;
}
