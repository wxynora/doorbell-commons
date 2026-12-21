import type {Mesh} from "three";
export function loadPiece(bytes:ArrayBuffer):Promise<Mesh>;
export function applyPalette(mesh:Mesh,colors:Uint8Array,stride:number,index:number):void;
