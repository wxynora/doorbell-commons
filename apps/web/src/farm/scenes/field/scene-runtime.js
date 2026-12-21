import { mountDoor, unmountDoor, doorPose, doorHit } from "./models/christmas-door.mjs";
import {christmasScene} from "./models/christmas.mjs";
import { canMirrorDecoration, applyDecorationMirror, decorationMirrorPose } from "./models/decoration-mirror.js";
import {expiredDecorationIds,withoutExpiredLeaseData} from "./decoration-leases.js";
import { planSharedLayout } from "./layout-sharing-plan.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createWorld, groundPoint } from "./models/world.js";
import { createFarmCamera, resizeFarmCamera, limitFarmView, CAMERA_TARGET, MIN_ZOOM, MAX_ZOOM } from "./models/camera.js";
import { createEnvironment, createSeasonController, createNightLighting } from "./models/environment.js";
import { createPlacement, CELL_SIZE } from "./models/placement.js";
import { createHousePlacement } from "./models/house-placement.js";
import { createFieldPlacement } from "./models/field-placement.js";
import { fieldPlots, normalizeFieldLayout } from "./models/field-layout.js";
import { createModelOutline } from "./models/model-outline.js";
import { DEFAULT_HOUSE_POSITION, houseExtensionRects } from "./models/house-geometry.js";
import { setRoofColor, ROOF_COLORS } from "./models/cottage.js";
import { createHouseStudy } from "./models/local-house-upgrades.js";
import { palette } from "./models/primitives.js";
import { createFairytaleHouse } from "./models/fairytale-house.mjs";
import { setStudyCanopy as setClassicCanopy } from "./models/local-house-upgrades.js";
import { createDecoration, disposeDecoration, invalidateDecorationShadows, updateDecorationLights, updateDecorationMotion, updateDecorationSeason } from "./models/decorations.js";
import { createNatureEffects } from "./models/nature-effects.js";
import { createWinterSnowman, SNOWMAN_MESSAGE } from "./models/winter-snowman.js";
import { NATIVE_TREE_POSITIONS } from "./models/native-trees.js";
import { captureWateringCan, applyWateringCanLayout } from "./models/watering-can.js";

export const roofChoices=Object.entries(ROOF_COLORS).map(([id,value])=>({id,...value}));
export { SNOWMAN_MESSAGE };
const setStudyCanopy=(house,floral)=>{if(!house.userData.houseKind)setClassicCanopy(house,floral);};

export function createFieldRuntime(host, options) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .99;
  host.append(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "农场三维场景，拖动转动视角，编辑时拖动摆件，R旋转，方向键移动，Esc取消");
  const scene = new T.Scene(), camera = createFarmCamera();
  const hemi = new T.HemisphereLight("#eef5ff", "#b7af9c", .94);
  const sun = new T.DirectionalLight("#fff0cc", 1.85);
  sun.position.set(-7,14,7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048,2048);
  // Cache the sun independently of local light shadows.
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11});
  sun.shadow.normalBias=.035;
  sun.shadow.bias=-.00015;
  scene.add(hemi,sun);
  let fieldLayout=null,fieldPlacement=null,selectedPlotId=null;
  const definePlots=plots=>fieldPlots(plots.map(p=>({...p,id:p.plot_id})),fieldLayout??undefined);
  const definitions = definePlots(options.plots);
  const world=createWorld(definitions,options.classicHouseLevel??options.houseLevel??1,options.houseStyle??"classic");
  let modelOutline=null;
  function setModelOutline(enabled){
    if(enabled&&!modelOutline)modelOutline=createModelOutline(renderer,world);
    else if(!enabled&&modelOutline){modelOutline.dispose();modelOutline=null;}
    else return;
    invalidateFarmShadows();
  }
  world.decorations=[];
  function invalidateFarmShadows() {
    sun.shadow.needsUpdate = true;
    invalidateDecorationShadows(world.decorations);
  }
  const winterSnowman=createWinterSnowman(world,options.houseLevel??1);
  let natureEffects=createNatureEffects(world.root,definitions,groundPoint);
  scene.add(world.root);
  const environment=createEnvironment(world.root), setNightLighting=createNightLighting(world);
  const christmas=christmasScene(()=>{
    environment.refreshRainSurfaces();
    modelOutline?.refresh();
  });
  const setSeason=createSeasonController(world.root);
  let setHouseSeason=()=>{};
  let nature=options.environment, data=null, placement=null, committed=null, pendingData=null;
  let fixtureEditing=false, importing=false, editing=false, saving=false, disposed=false, light=nature.night, roof="mint",canopy="plain",season=nature.season??"summer",boundaryItemId=null,pendingSeason=null;
  let placementKey="",fogWeather,housePlacement=null;
  const currentPlacement=()=>fieldPlacement??housePlacement??placement;
  const controls=new OrbitControls(camera,canvas);
  controls.target.copy(CAMERA_TARGET);
  controls.enableDamping=true; controls.dampingFactor=.08;
  limitFarmView(camera,controls);
  controls.minZoom=MIN_ZOOM; controls.maxZoom=MAX_ZOOM; controls.enablePan=false;
  controls.update(); controls.saveState();
  const listeners=[];
  const listen=(name,fn)=>{canvas.addEventListener(name,fn);listeners.push([name,fn]);};
  listen("webglcontextrestored",invalidateFarmShadows);
  const resize=()=>{const {width,height}=host.getBoundingClientRect();if(width&&height){resizeFarmCamera(camera,width,height);limitFarmView(camera,controls);controls.update();renderer.setSize(width,height);}};
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  const ray=new T.Raycaster(),pointer=new T.Vector2(),plane=new T.Plane(new T.Vector3(0,1,0),-.25);
  const pose=o=>({x:o.position.x,z:o.position.z,rotation:o.rotation.y});
  const capture=()=>({...committed?.stall_hidden!==undefined||!world.root.getObjectByName("market-stall").visible?{stall_hidden:!world.root.getObjectByName("market-stall").visible}:{},...committed?.hidden_trees||world.nativeTrees.some(o=>!o.visible)?{hidden_trees:world.nativeTrees.map(o=>!o.visible)}:{},...captureWateringCan(world.wateringCan,committed?.watering_can)?{watering_can:pose(world.wateringCan)}:{},...fieldLayout?{field:{...fieldLayout}}:{},...(committed?.trees||world.nativeTrees.some((o,i)=>o.position.x!==NATIVE_TREE_POSITIONS[i].x||o.position.z!==NATIVE_TREE_POSITIONS[i].z)?{trees:world.nativeTrees.map(o=>({x:o.position.x,z:o.position.z}))}:{}),house:{x:world.house.position.x,z:world.house.position.z,...world.house.position.style&&world.house.position.style!=="classic"||committed?.house?.style?{style:world.house.position.style??"classic"}:{}},roof,canopy,boundary_item_id:boundaryItemId,stall:pose(world.root.getObjectByName("market-stall")),decorations:world.decorations.map(o=>({instance_id:o.userData.instanceId,item_id:o.userData.itemId,...pose(o),...decorationMirrorPose(o),...doorPose(o)}))});
  const definition=id=>data?.catalog.find(d=>d.item_id===id);
  const inventory=id=>data?.inventory.find(d=>d.item_id===id);
  function remaining(id) {
    const def=definition(id), owned=inventory(id);
    if(!def||!owned) return false;
    if(def.purchase_mode==="unlock") return owned.unlocked;
    return world.decorations.filter(o=>o.userData.itemId===id).length<owned.owned_quantity;
  }
  function emit(message="") {
    const snowman=winterSnowman.object;
    // Edit previews update their geometry before reporting their state here.
    if(editing || (snowman && !snowman.visible))invalidateFarmShadows();
    winterSnowman.setVisible(!editing);
    const current=currentPlacement(),object=current?.object,id=object?.userData.itemId;
    const group=fieldPlacement?.groups[fieldPlacement.selected],columns=group?.columns??fieldLayout?.columns??6;
    options.onEditState({editing,valid:!saving&&(!current?.active||current.valid),treeMoving:fixtureEditing||!!placement?.active&&object?.userData.nativeTree!==undefined,houseMoving:!!housePlacement,fieldMoving:!!fieldPlacement,fieldColumns:columns,fieldRows:group?.rows??fieldLayout?.rows??Math.ceil(Math.max(0,...definitions.map(p=>p.id))/columns),...(fieldPlacement?{fieldGroup:fieldPlacement.selected,fieldGroups:fieldPlacement.groups.map(g=>({count:g.count}))}:{}),boundaryItemId,title:fixtureEditing?"场景物件收起":fieldPlacement?"移动田地":housePlacement?"移动房屋":importing?"导入布局预览":object?.userData.label||"布置农场",layoutPreview:importing,canFlip:!saving&&!!placement?.active&&canMirrorDecoration(object),mirrored:!!object&&object.scale.x<0,canAdd:!saving&&!!id&&remaining(id),canRemove:!saving&&!!placement?.active&&(!!id||object?.userData.nativeTree!==undefined||object===placement.stall),message});
  }
  function refreshNatureEffects(){
    disposeDecoration(world.root.getObjectByName("active-nature-event"));
    natureEffects=createNatureEffects(world.root,definitions,groundPoint);
    natureEffects.setEvent(nature.disaster,nature.flood);
    modelOutline?.refresh();
  }
  function refreshSnowman(){
    if(winterSnowman.sync(data?season:null,data?capture():null,data?.catalog)){
      environment.refreshRainSurfaces();
      invalidateFarmShadows();
    }
  }
  function setFieldLayout(value){
    const next=value?normalizeFieldLayout(value,definitions):null;
    if(JSON.stringify(next)===JSON.stringify(fieldLayout))return;
    fieldLayout=next;world.fieldLayout=next??undefined;
    const positions=fieldPlots(definitions,fieldLayout??undefined);
    definitions.splice(0,definitions.length,...positions);world.setPlots(definitions);
    invalidateFarmShadows();
    refreshNatureEffects();
    if(!editing)selectPlot(selectedPlotId);
  }
  function applyLayout(layout) {
    // Cancelling a live placement restores geometry before comparing the committed poses.
    if(currentPlacement()?.active)invalidateFarmShadows();
    fieldPlacement?.cancel();fieldPlacement?.dispose();fieldPlacement=null;
    housePlacement?.cancel();housePlacement?.dispose();housePlacement=null;
    placement?.cancel();
    const existing=new Map(world.decorations.map(object=>[object.userData.instanceId,object]));
    const next=[];
    const stall=world.root.getObjectByName("market-stall");
    const stallVisible=layout.stall_hidden!==true;
    if(stall.visible!==stallVisible)invalidateFarmShadows();
    stall.visible=stallVisible;
    const canBefore=captureWateringCan(world.wateringCan);
    applyWateringCanLayout(world.wateringCan,layout.watering_can);
    const housePosition=layout.house??DEFAULT_HOUSE_POSITION;
    const style=housePosition.style??'classic';
    if((world.house.position.style??'classic')!==style){
      invalidateFarmShadows();
      const previous=world.house;
      world.house=style==='classic'?createHouseStudy(world.root,palette(),data.house?.classic_level??Math.min(data.house?.level??1,3)):createFairytaleHouse(world.root,style);
      world.house.position.set(previous.position.x,previous.position.y,previous.position.z);world.house.position.style=style;
      world.house.traverse(o=>{o.userData.house=true;});world.glow=world.house.getObjectByName('cottage-exterior-light');
      disposeDecoration(previous);setHouseSeason=createSeasonController(world.house);setHouseSeason(season);setNightLighting(light,nature.night);
      setRoofColor(world.house,roof);setStudyCanopy(world.house,canopy==='floral');
    }
    setFieldLayout(layout.field);
    let surfacesChanged=world.house.position.x!==housePosition.x||world.house.position.z!==housePosition.z;
    surfacesChanged||=JSON.stringify(canBefore)!==JSON.stringify(captureWateringCan(world.wateringCan));
    world.house.position.x=housePosition.x;world.house.position.z=housePosition.z;
    world.nativeTrees.forEach((object,i)=>{const visible=layout.hidden_trees?.[i]!==true;if(object.visible!==visible)surfacesChanged=true;object.visible=visible;const point=(layout.trees??NATIVE_TREE_POSITIONS)[i];if(object.position.x!==point.x||object.position.z!==point.z)surfacesChanged=true;object.position.set(point.x,.24,point.z);});
    surfacesChanged||=stall.position.x!==layout.stall.x||stall.position.z!==layout.stall.z||stall.rotation.y!==layout.stall.rotation;
    stall.position.x=layout.stall.x;stall.position.z=layout.stall.z;stall.rotation.y=layout.stall.rotation;
    if(roof!==layout.roof){roof=layout.roof;setRoofColor(world.house,roof);}
    const nextCanopy=layout.canopy??"plain";
    if(canopy!==nextCanopy){canopy=nextCanopy;setStudyCanopy(world.house,canopy==="floral");surfacesChanged=true;}
    const nextBoundary=layout.boundary_item_id??null;
    if(boundaryItemId!==nextBoundary){
      boundaryItemId=nextBoundary;
      world.setBoundaryStyle(boundaryItemId?.slice("farm_decor:".length)??null);
      invalidateFarmShadows();
    }
    for(const item of layout.decorations) {
      const def=definition(item.item_id);
      if(!def)throw new Error("装饰目录尚未包含已保存的物品，请重新读取");
      let object=existing.get(item.instance_id);
      existing.delete(item.instance_id);
      if(object&&(object.userData.itemId!==item.item_id||object.userData.decorationId!==def.model_id)){
        disposeDecoration(object);object=null;
      }
      if(!object){object=createDecoration(def.model_id,season);world.root.add(object);surfacesChanged=true;}
      object.userData.instanceId=item.instance_id;object.userData.itemId=item.item_id;
      if(object.position.x!==item.x||object.position.z!==item.z||object.rotation.y!==item.rotation||(object.scale.x<0)!==(item.mirrored??false))surfacesChanged=true;
      if(item.door)mountDoor(world.house,object);
      else {
        unmountDoor(object);
        object.position.set(item.x,.25,item.z);object.rotation.y=item.rotation;applyDecorationMirror(object,item.mirrored);
      }
      next.push(object);
    }
    for(const object of existing.values()){disposeDecoration(object);surfacesChanged=true;}
    // Placement retains this array, so update its contents rather than replace it.
    world.decorations.splice(0,world.decorations.length,...next);
    world.houseBlockedRects=houseExtensionRects(housePosition,data.house?.classic_level??data.house?.level??1);
    const nextPlacementKey=JSON.stringify([data.grid,housePosition,world.houseBlockedRects,fieldLayout]);
    if(!options.readOnly&&placementKey!==nextPlacementKey){
      const oldGrid=world.root.getObjectByName("placement-grid");
      if(oldGrid)disposeDecoration(oldGrid);
      placement=data.grid ? createPlacement(world,data.grid) : null;
      placementKey=nextPlacementKey;
    }
    christmas.sync(world,nature);
    if(surfacesChanged){
      environment.refreshRainSurfaces();
      invalidateFarmShadows();
    }
    refreshSnowman();
    modelOutline?.refresh();
  }
  function setDecorations(value) {
    if (value === data || value === pendingData) return;
    if(!options.readOnly)value=withoutExpiredLeaseData(value);
    if(editing){pendingData=value;return;}
    data=value;committed=structuredClone(value.layout);applyLayout(committed);
  }
  function finish() {
    fixtureEditing=false;importing=false;editing=false;controls.enabled=true;selectPlot(selectedPlotId);
    const nextSeason=pendingSeason;pendingSeason=null;if(nextSeason)season=nextSeason;
    emit();options.onFinishEditing();
    if(pendingData){const next=pendingData;pendingData=null;setDecorations(next);}
    if(nextSeason){
      updateDecorationSeason(world.decorations,season);
      invalidateFarmShadows();
    }
    refreshSnowman();
    modelOutline?.refresh();
  }
  function requestEdit(start) {
    if (!options.onRequestEdit || editing) start();
    else options.onRequestEdit(() => { if (!disposed && active && !editing && placement) start(); });
  }
  function begin(object,adding=false) {
    if(saving)return;
    if(placement.active&&!placement.confirm()){emit("先把当前装饰移到可放置的绿色格子");return;}
    editing=true;controls.enabled=false;world.selector.visible=false;
    placement.begin(object,adding);emit();canvas.focus();
  }
  function startNativeTreeMove(index){
    if(!data||!placement||editing||saving||!world.nativeTrees[index])return;
    world.nativeTrees[index].visible=true;
    begin(world.nativeTrees[index]);
  }
  function startStallMove(){
    if(!data||!placement||editing||saving)return;
    placement.stall.visible=true;begin(placement.stall);
  }
  function hideStall(){
    if(!data||!placement||editing||saving)return;
    editing=true;fixtureEditing=true;controls.enabled=false;world.selector.visible=false;
    placement.stall.visible=false;emit();
  }
  function hideNativeTree(index){
    if(!data||editing||saving||!world.nativeTrees[index])return;
    editing=true;fixtureEditing=true;controls.enabled=false;world.selector.visible=false;
    world.nativeTrees[index].visible=false;emit();
  }
  function startHouseMove(){
    if(!data||!placement||editing||saving)return;
    housePlacement=createHousePlacement(world,data.house?.level??1);
    editing=true;controls.enabled=false;world.selector.visible=false;
    housePlacement.begin();emit();canvas.focus();
  }
  function startFieldMove(){
    if(!data||!placement||editing||saving||!definitions.length)return;
    fieldPlacement=createFieldPlacement(world,data.house?.level??1,setFieldLayout);
    editing=true;controls.enabled=false;world.selector.visible=false;
    fieldPlacement.begin();emit();canvas.focus();
  }
  function changeFieldColumns(columns){
    if(saving||!fieldPlacement)return false;
    const changed=fieldPlacement.setColumns(columns);emit();return changed;
  }
  function changeFieldRows(rows){
    if(saving||!fieldPlacement)return false;
    const changed=fieldPlacement.setRows(rows);emit();return changed;
  }
  function selectFieldGroup(index){if(saving||!fieldPlacement)return false;const changed=fieldPlacement.select(index);emit();return changed;}
  function splitFieldGroup(count){if(saving||!fieldPlacement)return false;const changed=fieldPlacement.split(count);emit();modelOutline?.refresh();return changed;}
  function mergeFieldGroup(index){if(saving||!fieldPlacement)return false;const changed=fieldPlacement.merge(index);emit();modelOutline?.refresh();return changed;}
  function startPlacement(id, source = null) {
    if(!data||!placement||saving||housePlacement||fieldPlacement)return;
    const def=definition(id);
    if(!def||!remaining(id)){emit("背包里没有可用的这件装饰");return;}
    if(placement.active&&!placement.valid){emit("先摆好当前装饰，再追加下一件");return;}
    const object=createDecoration(def.model_id,season);
    if(source){object.rotation.y=source.rotation.y;applyDecorationMirror(object,source.scale.x<0);}
    const free=placement.findFree(object,source?.position);
    if(!free){disposeDecoration(object);emit("没有合适的空位，请先调整或收起其他装饰");return;}
    object.userData.instanceId=crypto.randomUUID();object.userData.itemId=id;
    object.position.set(free.x,.25,free.z);
    world.root.add(object);world.decorations.push(object);christmas.sync(world,nature);begin(object,true);
  }
  function previewLayout(source) {
    if(!data||!placement||editing||saving)throw new Error("请先结束当前布置，再导入布局。");
    try {
      applyLayout({...committed,decorations:[]});
      const result=planSharedLayout(source,data,(id,pose)=>{
        if(id==="stall") {
          const stall=placement.stall,rotation=stall.rotation.y;
          stall.rotation.y=pose.rotation;
          if(!placement.canPlace(pose,stall)){stall.rotation.y=rotation;return false;}
          stall.position.x=pose.x;stall.position.z=pose.z;return true;
        }
        const def=definition(id),object=createDecoration(def.model_id,season);
        object.position.set(pose.x,.25,pose.z);object.rotation.y=pose.rotation;applyDecorationMirror(object,pose.mirrored);
        if(!placement.canPlace(pose,object)){disposeDecoration(object);return false;}
        object.userData.itemId=id;world.root.add(object);world.decorations.push(object);return true;
      });
      for(let i=0;i<world.decorations.length;i++)world.decorations[i].userData.instanceId=result.layout.decorations[i].instance_id;
      roof=result.layout.roof;setRoofColor(world.house,roof);
      canopy=result.layout.canopy;setStudyCanopy(world.house,canopy==="floral");
      environment.refreshRainSurfaces();
      christmas.sync(world,nature);
      importing=true;editing=true;world.selector.visible=false;emit();
      return result.skipped;
    } catch(error) {applyLayout(committed);throw error;}
  }
  function cancel() {if(!editing||saving)return;applyLayout(committed);finish();}
  function changeHouseStyle(style){
    if(!data||saving||!data.house?.unlocked_styles?.includes(style))return;
    const layout=capture();layout.house.style=style;
    editing=true;controls.enabled=false;world.selector.visible=false;applyLayout(layout);
    housePlacement=createHousePlacement(world,data.house?.classic_level??data.house?.level??1);
    housePlacement.begin();emit();
  }
  function changeRoof(key) {
    if(!data||saving||!ROOF_COLORS[key])return;
    editing=true;controls.enabled=false;world.selector.visible=false;
    roof=key;setRoofColor(world.house,key);emit();
  }
  function changeCanopy(key) {
    if(!data||saving||!(key==="plain"||key==="floral"))return;
    if(key==="floral"&&!data.house?.canopy_unlocked)return;
    editing=true;controls.enabled=false;world.selector.visible=false;
    canopy=key;setStudyCanopy(world.house,key==="floral");emit();
  }
  function changeBoundary(id) {
    const allowed=new Set(["farm_decor:white_fence","farm_decor:timber_fence","farm_decor:stone_wall","farm_decor:hedge","farm_decor:ghost_fence"]);
    if(!data||saving||(id!==null&&(!allowed.has(id)||!inventory(id)?.unlocked)))return false;
    editing=true;controls.enabled=false;world.selector.visible=false;boundaryItemId=id;
    world.setBoundaryStyle(id?.slice("farm_decor:".length)??null);emit();return true;
  }
  async function save() {
    if(!editing||saving)return;
    if(fieldPlacement?!fieldPlacement.valid:housePlacement?!housePlacement.valid:placement.active&&!placement.confirm()){emit("红色位置不能保存，请移到绿色格子");return;}
    saving=true;emit("正在保存布置…");
    try {
      const layout=capture();await options.onSaveLayout(layout);
      if(disposed)return;
      committed=structuredClone(layout);saving=false;
      if(fieldPlacement||housePlacement){currentPlacement().confirm();applyLayout(committed);}
      environment.refreshRainSurfaces();finish();
    } catch(error) {saving=false;emit(error instanceof Error?error.message:"保存未完成，布置还在编辑中");}
  }
  function rotate(){if(saving||fieldPlacement||housePlacement||!placement?.active)return;placement.rotate();emit();}
  function flip(){
    if(saving||fieldPlacement||housePlacement||!placement?.active)return;
    const object=placement.object;
    if(applyDecorationMirror(object,object.scale.x>=0))emit();
  }
  function addOne(){if(housePlacement||fieldPlacement)return;const source=placement?.object,id=source?.userData.itemId;if(id)startPlacement(id,source);}
  function remove(){
    if(saving||fieldPlacement||housePlacement)return;
    if(placement?.active&&(placement.object.userData.nativeTree!==undefined||placement.object===placement.stall)){const object=placement.object;placement.cancel();object.visible=false;fixtureEditing=true;emit("已收起，点击保存完成布置");return;}
    if(placement?.remove()){christmas.sync(world,nature);emit("已收起，点击保存完成布置");}
  }
  function pointerRay(e){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);}
  function move(e){pointerRay(e);const p=ray.ray.intersectPlane(plane,new T.Vector3());if(p){currentPlacement().move(p.x-(houseDrag?.x??0),p.z-(houseDrag?.z??0),ray.ray);emit();}}
  let down=null,moved=false,houseDrag=null;
  listen("pointerdown",e=>{
    down=[e.clientX,e.clientY];moved=false;houseDrag=null;
    if(housePlacement||fieldPlacement||(placement?.active&&placement.object.userData.nativeTree!==undefined)){pointerRay(e);const p=ray.ray.intersectPlane(plane,new T.Vector3());const target=currentPlacement().object;if(p)houseDrag={x:p.x-target.position.x,z:p.z-target.position.z};}
    if(editing)canvas.setPointerCapture(e.pointerId);
  });
  listen("pointermove",e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>7)moved=true;if(down&&currentPlacement()?.active&&!saving)move(e);});
  listen("pointercancel",()=>{down=null;});
  listen("pointerup",e=>{
    if(saving||importing){down=null;return;}
    if(currentPlacement()?.active){move(e);down=null;return;}
    if(!down||moved){down=null;return;}down=null;if(options.readOnly)return;pointerRay(e);
    const hit=ray.intersectObject(world.root,true).find(h=>h.object.isMesh&&(h.object.userData.nativeTree===undefined||world.nativeTrees[h.object.userData.nativeTree].visible)&&(!h.object.userData.stall||world.root.getObjectByName("market-stall").visible));
    const hanging=hit?.object.userData.house && !editing ? doorHit(world,ray.ray) : null;
    if(hanging)requestEdit(()=>{if(placement && world.decorations.includes(hanging))begin(hanging);});
    else if(hit?.object.userData.winterSnowman&&!editing)emit(SNOWMAN_MESSAGE);
    else if(hit?.object.userData.nativeTree!==undefined&&!editing)requestEdit(()=>startNativeTreeMove(hit.object.userData.nativeTree));
    else if(hit?.object.userData.house&&!editing)options.onSelectHouse?.();
    else if(hit?.object.userData.wateringCan)requestEdit(()=>{if(placement)begin(world.wateringCan);});
    else if(hit?.object.userData.decoration){
      const id=hit.object.userData.decoration.userData.instanceId;
      requestEdit(()=>{
        const object=world.decorations.find(item=>item.userData.instanceId===id);
        if(placement&&object)begin(object);
      });
    }
    else if(hit?.object.userData.stall)requestEdit(()=>{if(placement?.stall.visible)begin(placement.stall);});
    else if(hit?.object.userData.plot&&!editing)options.onSelectPlot(hit.object.userData.plot.id);
    else if(hit?.object===world.water)world.waterMaterial.uniforms.ripple.value.set(hit.point.x,hit.point.z,time);
  });
  listen("keydown",e=>{
    if(!editing)return;
    if(e.key==="Escape")cancel();
    else if(e.key==="Enter")void save();
    else if(e.key.toLowerCase()==="r")rotate();
    else if(e.key.startsWith("Arrow")&&currentPlacement()?.active&&!saving){
      e.preventDefault();const current=currentPlacement(),{x,z}=current.object.position;
      current.move(x+(e.key==="ArrowRight"?CELL_SIZE:e.key==="ArrowLeft"?-CELL_SIZE:0),z+(e.key==="ArrowDown"?CELL_SIZE:e.key==="ArrowUp"?-CELL_SIZE:0));emit();
    }
  });
  function selectPlot(id){selectedPlotId=id;const plot=definitions.find(p=>p.id===id);world.selector.visible=!!plot;if(plot){world.selector.position.set(plot.x,.46,plot.z);world.selector.scale.setScalar(.5);}}
  function setPlots(value){
    const next=definePlots(value);
    const occupancyChanged=next.some((plot,i)=>(plot.state==="empty")!==(definitions[i].state==="empty"));
    const geometryChanged=next.some((plot,i)=>{
      const previous=definitions[i];
      return plot.state!==previous.state||plot.seed_type!==previous.seed_type||plot.x!==previous.x||plot.z!==previous.z;
    });
    definitions.splice(0,definitions.length,...next);
    world.setPlots(next);
    if(geometryChanged)invalidateFarmShadows();
    if(occupancyChanged){
      // Pest nodes depend on planted/empty plots; keep the rest of the farm alive.
      refreshNatureEffects();
    }
    modelOutline?.refresh();
  }
  function setEnvironment(value){
    const nextSeason=value.season??"summer";
    if(nextSeason!==(nature.season??"summer"))invalidateFarmShadows();
    nature=value;christmas.sync(world,nature);setSeason(nextSeason);setHouseSeason(nextSeason);
    if(nextSeason!==season){if(editing)pendingSeason=nextSeason;else{season=nextSeason;updateDecorationSeason(world.decorations,season);}}
    natureEffects.setEvent(value.disaster,value.flood);
    environment.setWeather(["light_snow","blizzard"].includes(value.weather)?"snow":["light_rain","heavy_rain","thunderstorm","freezing_rain"].includes(value.weather)?"rain":"clear");
    if(!editing)refreshSnowman();
    modelOutline?.refresh();
    if(fogWeather!==value.weather){scene.fog=value.weather==="fog"?new T.FogExp2("#b8c9c8",.025):null;fogWeather=value.weather;}
  }
  setEnvironment(nature);
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const nightSun=new T.Color("#acc4e4"),nightSky=new T.Color("#f4f1d6"),nightGround=new T.Color("#819474");
  let time=0,last=performance.now(),frame=null,active=options.active??true;
  function syncActivity(){
    if(disposed)return;
    if(active&&!document.hidden){
      if(frame===null){resize();last=performance.now();frame=requestAnimationFrame(animate);}
    } else if(frame!==null){cancelAnimationFrame(frame);frame=null;}
  }
  function setActive(value){
    if(disposed||active===value)return;
    active=value;down=null;
    syncActivity();
  }
  const visibilityChanged=()=>{down=null;syncActivity();};
  document.addEventListener("visibilitychange",visibilityChanged);
  function expireLeases(){
    if(options.readOnly)return;
    const expired=new Set(expiredDecorationIds(data));if(!expired.size)return;
    const current=currentPlacement();if(expired.has(current?.object?.userData.itemId))current.cancel();
    data=withoutExpiredLeaseData(data);
    if(committed)committed={...committed,decorations:committed.decorations.filter(item=>!expired.has(item.item_id))};
    if(pendingData)pendingData=withoutExpiredLeaseData(pendingData);
    for(const object of [...world.decorations])if(expired.has(object.userData.itemId)){object.removeFromParent();world.decorations.splice(world.decorations.indexOf(object),1);disposeDecoration(object);invalidateFarmShadows();}
    modelOutline?.refresh();environment.refreshRainSurfaces();emit();
  }
  function animate(now){
    frame=null;
    if(disposed||!active||document.hidden)return;
    expireLeases();
    const dt=Math.min((now-last)/1000,.08);last=now;if(!reduce.matches)time+=dt;
    light=T.MathUtils.damp(light,nature.night,3,dt);
    const overcast=["cloudy","fog","heavy_rain","thunderstorm","blizzard","freezing_rain"].includes(nature.weather);
    sun.color.set(nature.weather==="hot"?"#ffedc0":"#fff0cc").lerp(nightSun,light);
    sun.intensity=T.MathUtils.lerp(1.85,.12,light)*(nature.weather==="light_rain"?.78:overcast?.62:1);
    const sunX=-7-light*7,sunY=14-light*8;
    if(sun.position.x!==sunX||sun.position.y!==sunY){
      sun.position.set(sunX,sunY,7);
      sun.shadow.needsUpdate = true;
    }
    hemi.color.set("#eef5ff").lerp(nightSky,light);
    hemi.groundColor.set("#b7af9c").lerp(nightGround,light);hemi.intensity=T.MathUtils.lerp(.94,.32,light);
    renderer.toneMappingExposure=T.MathUtils.lerp(.99,.93,light);
    setNightLighting(light,nature.night);updateDecorationLights(world.decorations,light);updateDecorationMotion(world.decorations,time);
    world.update(time,light);natureEffects.update(time);environment.update(time,light,scene,camera);limitFarmView(camera,controls);controls.update();
    if(modelOutline)modelOutline.render(scene,camera);else renderer.render(scene,camera);
    frame=requestAnimationFrame(animate);
  }
  if(active&&!document.hidden)frame=requestAnimationFrame(animate);
  return {previewLayout,setActive,setModelOutline,setPlots,setEnvironment,setDecorations,selectPlot,startPlacement,startNativeTreeMove,hideNativeTree,startStallMove,hideStall,startHouseMove,changeHouseStyle,startFieldMove,changeFieldColumns,changeFieldRows,selectFieldGroup,splitFieldGroup,mergeFieldGroup,rotate,flip,addOne,remove,cancel,save,changeRoof,changeCanopy,changeBoundary,
    zoom(factor){camera.zoom=T.MathUtils.clamp(camera.zoom*factor,MIN_ZOOM,MAX_ZOOM);camera.updateProjectionMatrix();},
    resetView(){controls.reset();},
    dispose(){disposed=true;if(frame!==null)cancelAnimationFrame(frame);frame=null;document.removeEventListener("visibilitychange",visibilityChanged);observer.disconnect();for(const [name,fn] of listeners)canvas.removeEventListener(name,fn);controls.dispose();modelOutline?.dispose();winterSnowman.dispose();environment.dispose();christmas.dispose();world.dispose();renderer.dispose();canvas.remove();}
  };
}
