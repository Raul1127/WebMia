import { listCollage } from "@/lib/repo";
import { CollageEditor } from "@/components/admin/CollageEditor";

export default function CollagePage() {
  return (
    <div className="adm-page adm-page--wide">
      <div className="adm-head">
        <h1>Collage</h1>
        <p className="adm-help">Las fotos que rodean el calendario. Cada cambio se guarda solo y se ve al momento en la vista previa.</p>
      </div>
      <CollageEditor initial={listCollage()} />
    </div>
  );
}
