import type { CollagePhoto, CollageSlot } from "@/lib/types";

const LEFT: CollageSlot[] = ["top-left", "left", "bottom-left"];
const RIGHT: CollageSlot[] = ["top-right", "right", "bottom-right"];
const ROW: Record<CollageSlot, "top" | "middle" | "bottom"> = {
  "top-left": "top",
  "top-right": "top",
  left: "middle",
  right: "middle",
  "bottom-left": "bottom",
  "bottom-right": "bottom",
};

export function Polaroid({ photo }: { photo: CollagePhoto }) {
  return (
    <figure
      className="polaroid"
      data-row={ROW[photo.slot]}
      style={
        {
          "--x": `${photo.offsetX}%`,
          "--y": `${photo.offsetY}%`,
          "--r": `${photo.rotation}deg`,
          "--s": photo.scale,
          zIndex: photo.zIndex,
        } as React.CSSProperties
      }
    >
      <div className="polaroid__img" data-slot={`collage-${photo.id}`} data-alt="Una foto vuestra">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={photo.caption || "Una foto nuestra"} width={480} height={600} loading="eager" />
      </div>
      {photo.caption && <figcaption>{photo.caption}</figcaption>}
    </figure>
  );
}

export function CollageRail({ side, photos }: { side: "left" | "right"; photos: CollagePhoto[] }) {
  const slots = side === "left" ? LEFT : RIGHT;
  const mine = photos.filter((p) => slots.includes(p.slot));
  return (
    <div className={`rail rail--${side}`}>
      {mine.map((p) => (
        <Polaroid key={p.id} photo={p} />
      ))}
    </div>
  );
}

/** El tablero completo: collage a los lados, el contenido en el centro. */
export function Board({ photos, children }: { photos: CollagePhoto[]; children: React.ReactNode }) {
  return (
    <div className="board">
      <CollageRail side="left" photos={photos} />
      <div className="board__center">{children}</div>
      <CollageRail side="right" photos={photos} />
    </div>
  );
}
