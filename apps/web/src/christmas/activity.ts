import type { ShopAction } from "./merge-model";

export const materialNames = { fir: "松枝", ribbon: "缎带", lights: "灯串" } as const;
export type Material = keyof typeof materialNames;
export type Materials = Record<Material, number>;

export const residents = ["a", "b"] as const;
export type Resident = typeof residents[number];

export const projects = {
  bridgebells: {title:"铃声拱桥",needs:{fir:2,ribbon:2,lights:1},detail:"沿桥栏铺满松枝，两道糖杖拱门垂下金星。"},
  riverstars: {title:"满河星灯",needs:{fir:0,ribbon:1,lights:4},detail:"从上游到河湾，水面亮起一串漂流的小星星。"},
  lanterns: {title:"归家灯笼",needs:{fir:2,ribbon:0,lights:4},detail:"沿全区小路点亮红底金帽的小灯笼。"},
  doorsteps: {title:"家家有礼",needs:{fir:2,ribbon:3,lights:1},detail:"每一户的篱笆前都堆起礼物，门口挂上缎带和星灯。"},
  snowparty: {title:"雪人乐队",needs:{fir:1,ribbon:2,lights:2},detail:"广场和远处的雪坡上，戴绒帽的小雪人牵起灯串。"},
  wreath: { title: "街口花环", needs: { fir: 3, ribbon: 2, lights: 0 }, detail: "给入街的木门架挂上松枝和红蝴蝶结。" },
  lane: { title: "暖灯长街", needs: { fir: 0, ribbon: 2, lights: 3 }, detail: "从第一户的屋檐到河边，牵一串暖灯。" },
  post: { title: "河边邮亭", needs: { fir: 3, ribbon: 0, lights: 2 }, detail: "点亮收信窗，放一只节日红邮筒。" },
  tree: { title: "居民区圣诞树", needs: { fir: 3, ribbon: 3, lights: 3 }, detail: "把公用树位上的云杉挂满灯和红球。" },
} as const;
export type Project = keyof typeof projects;

export const materialIds = Object.keys(materialNames) as Material[];
export const projectIds = ["wreath","lane","post","tree","bridgebells","riverstars","lanterns","doorsteps","snowparty"] as Project[];

export function emptyMaterials(): Materials {
  return { fir: 0, ribbon: 0, lights: 0 };
}

export interface ActivityView {
  finished?:boolean; eventPhase?:string;
  eventGold:number; gold:number; reminder:string;
  diary?: import("./limited/calendar").Diary;
  evening:number;
  tips:number;
  wallet: Materials;
  claimed: Materials | null;
  donated: number | null;
  progress:number; goalTotal:number; unlocked:Project[]; moment?:{progress:number;goal:number};
}

export type ActivityCommand =
  | { action:"buy"; id:string; item: Material | keyof typeof import("./limited/calendar").prices }
  | { action: "claim"; run: string; evening: number; moves: readonly ShopAction[] }
  | { action: "donate"; id: string; material: Material; count: number };

export function districtProgress(progress:number) {
  let goalTotal=0;
  const unlocked:Project[]=[];
  for(const id of projectIds){
    goalTotal+=Object.values(projects[id].needs).reduce<number>((a,b)=>a+b,0);
    if(progress>=goalTotal)unlocked.push(id);
  }
  return {progress,goalTotal,unlocked};
}
