import test from "node:test";
import assert from "node:assert/strict";
import {christmasPalette,christmasItems} from "./christmas.mjs";
import {createDecoration,disposeDecoration} from "./decorations.js";
import {createFairytaleHouse} from "./fairytale-house.mjs";
import {Group} from "three";
import {boundFarmDecorationLayoutSaveRequestSchema,boundFarmDecorationsReadSuccessSchema} from "../../../../../../../packages/protocol/src/farm-decoration.ts";

test("Christmas styles and rotated furniture survive the farm save and read schemas",()=>{
  const home=createFairytaleHouse(new Group(),"frosting");
  const decorations=Object.keys(christmasItems).map((id,i)=>{
    const obj=createDecoration(id);
    assert.deepEqual(obj.userData.cells,christmasItems[id].cells);
    disposeDecoration(obj);
    return {instance_id:crypto.randomUUID(),item_id:"farm_decor:"+id,x:i,z:0,rotation:Math.PI/4};
  });
  const layout={house:{x:.35,z:-4.92,style:home.userData.houseKind},roof:"mint",canopy:"plain",
    stall:{x:0,z:1,rotation:0},decorations};
  const save=boundFarmDecorationLayoutSaveRequestSchema.parse({expected_revision:"1",idempotency_key:crypto.randomUUID(),layout});
  const reply=boundFarmDecorationsReadSuccessSchema.parse({revision:"2",server_time:new Date().toISOString(),
    data:{layout:save.layout,catalog:[],inventory:[],coins:0,grid:{cell_size:.94,z_origin:-1.44,land_cells:[],river_cells:[]},
    house:{level:4,classic_level:3,canopy_unlocked:false,blocked_rects:[],style:"frosting",unlocked_styles:["classic","frosting"]},
    environment:{status:"active",season:{id:"winter",name:"冬"},weather:{condition:"light_snow"},night:1,disaster:null}}});
  assert.deepEqual(reply.data.layout,layout);
  assert.equal(reply.data.layout.house.style,"frosting");
  assert.ok(!boundFarmDecorationLayoutSaveRequestSchema.safeParse({...save,layout:{...layout,house:{...layout.house,style:"unknown"}}}).success);
});
test("the farm selects all baked seasons, precipitation and night variants",()=>{
  const indices=[];
  for(const season of ["spring","summer","autumn","winter"])
    for(const weather of ["sunny","heavy_rain","light_snow"])
      for(const night of [0,1])indices.push(christmasPalette({season,weather,night}));
  assert.deepEqual(indices,Array.from({length:24},(_,i)=>i));
});


import {Ray,Vector3} from "three";
import {doorHit,doorPose,mountDoor,unmountDoor} from "./christmas-door.mjs";

test("the hollow centre selects the hanging decoration after moving or changing house",()=>{
  const house=new Group(), item=createDecoration("christmas_wreath");
  const world={house,decorations:[item]};
  for(const style of ["classic","pumpkin","stump","mushroom","witch_pumpkin","rose_cottage","frosting"]){
    house.position.style=style;
    mountDoor(house,item);
    const before=item.position.clone();
    house.position.x+=.94;
    mountDoor(house,item);
    assert.ok(Math.abs(item.position.x-before.x-.94)<1e-6);
    const centre=item.position.clone().add(new Vector3(0,.47*item.scale.y,2));
    const ray=new Ray(centre,new Vector3(0,0,-1));
    assert.equal(doorHit(world,ray),item);
    ray.origin.x+=1;
    assert.equal(doorHit(world,ray),undefined);
    const layout={roof:"mint",canopy:"plain",stall:{x:-3.76,z:2.32,rotation:0},
      house:{x:house.position.x,z:house.position.z,style},
      decorations:[{instance_id:crypto.randomUUID(),item_id:"farm_decor:christmas_wreath",...doorPose(item)}]};
    const save=boundFarmDecorationLayoutSaveRequestSchema.parse({layout,expected_revision:"1",idempotency_key:crypto.randomUUID()});
    assert.equal(save.layout.decorations[0].door,true);
  }
  unmountDoor(item);
  assert.equal(item.scale.x,1);
  assert.deepEqual(doorPose(item),{});
});
