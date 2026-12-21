import * as T from "three";

// Local centre of each front door and width available for a hanging decoration.
const doors = {
  classic: [1.13, 1.58, 1.70, .66],
  pumpkin: [-.65, 1.67, 2.37, .76],
  stump: [-.5, 1.85, 2.37, .77],
  mushroom: [-.6, 1.73, 2.04, .72],
  rose_cottage: [-1.36, 2.65, 1.31, .5],
  witch_pumpkin: [-.02, 1.27, 1.25, .52],
  frosting: [.145, .91, 1.60, .52],
};
const hangable = new Set(["christmas_wreath","christmas_stocking","christmas_cookie"]);

function doorOf(house) {
  return doors[house.position.style ?? house.userData.houseKind ?? "classic"];
}

export function pointsAtDoor(house, object, ray) {
  if (!hangable.has(object.userData.decorationId)) return false;
  const [x,y,z,width] = doorOf(house);
  const center = new T.Vector3(x,y,z).add(house.position);
  return ray.distanceToPoint(center) <= width;
}

export function mountDoor(house, object) {
  const [x,y,z,width] = doorOf(house);
  object.userData.door = true;
  object.rotation.y = 0;
  object.scale.setScalar(width / .94);
  object.position.set(x,y-width*.5,z+width*.1).add(house.position);
}

export function unmountDoor(object) {
  if (!object.userData.door) return;
  delete object.userData.door;
  object.scale.setScalar(1);
}

export function doorPose(object) {
  // Coordinates are local to the slot. Never persist a house's world position here.
  return object.userData.door ? {door:true,x:0,z:0,rotation:0} : {};
}

// A tap through the hollow centre of a wreath hits the underlying house mesh.
export function doorHit(world, ray) {
  const object = world.decorations.find(o=>o.userData.door);
  if (!object) return;
  const width = doorOf(world.house)[3];
  const center = object.position.clone().add(new T.Vector3(0,width*.5,width*.1));
  if (ray.distanceToPoint(center) <= width*.55) return object;
}
