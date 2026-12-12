// Initial structural contracts; runtime validation lives in validation.mjs.
// Optional metadata preserves compatibility with schema 0.1.0 documents.
export type ObjectType = 'rectangle' | 'circle' | 'star' | 'text' | 'button' | 'pattern' | 'icon' | 'emblem';
export interface GraphicObject {
  id: string; type: ObjectType; name?: string;
  x: number; y: number; w: number; h: number;
  rotation: number; scale: number; opacity: number;
  fill: string; stroke: string; outline: number; depth: number;
  size: number; points: number; visible?: boolean; locked?: boolean;
  masterId?: string; groupId?: string; artboardId?: string;
  overrides?: Record<string, unknown>;
  [property: string]: unknown;
}
export interface DesignDocument {
  schemaVersion: '0.1.0'; objects: GraphicObject[];
  width?: number; height?: number;
  groups?: GraphicGroup[];
  artboards?: Artboard[];
  motion?: MotionSettings;
  masters?: ComponentMaster[];
  assets?: SavedAsset[];
  [property: string]: unknown;
}

export interface MotionSettings {
  name?: string; duration?: number; intensity?: number; stagger?: number; loop?: boolean;
  [property: string]: unknown;
}
export interface Artboard { id: string; name: string; motion?: MotionSettings; }
export interface GraphicGroup { id: string; name: string; parentId?: string; }
export interface ComponentMaster { id: string; properties: GraphicObject; [property: string]: unknown; }
export interface SavedAsset { id: string; name: string; objects: GraphicObject[]; groups: GraphicGroup[]; }
