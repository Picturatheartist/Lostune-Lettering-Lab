// Initial structural contracts; runtime validation remains in core.mjs.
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
  [property: string]: unknown;
}
