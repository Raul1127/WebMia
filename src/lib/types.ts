export type BlockType = "text" | "image" | "video" | "audio" | "link" | "quote" | "coupon";
export const BLOCK_TYPES: BlockType[] = ["text", "image", "video", "audio", "link", "quote", "coupon"];

export type MediaKind = "image" | "video" | "audio";

export interface MediaRef {
  id: string;
  kind: MediaKind;
  mime: string;
  url: string;
}

export interface Block {
  id: string;
  type: BlockType;
  position: number;
  title: string | null;
  body: string | null;
  url: string | null;
  caption: string | null;
  media: MediaRef | null;
}

/** Lo único que la parte pública sabe de un día bloqueado. */
export interface DayStatus {
  date: string;
  unlockAt: string; // ISO UTC
  unlocked: boolean;
  isSpecial: boolean;
}

export interface DayContent {
  date: string;
  unlockAt: string;
  isSpecial: boolean;
  title: string | null;
  blocks: Block[];
}

export interface CollagePhoto {
  id: string;
  mediaId: string;
  url: string;
  slot: CollageSlot;
  offsetX: number;
  offsetY: number;
  rotation: number;
  scale: number;
  zIndex: number;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
}

export type CollageSlot = "top-left" | "left" | "bottom-left" | "top-right" | "right" | "bottom-right";
export const COLLAGE_SLOTS: CollageSlot[] = ["top-left", "left", "bottom-left", "top-right", "right", "bottom-right"];
