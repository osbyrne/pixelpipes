import type { PipelineImage } from "@pixel/linear-editor/image";
import { useEditor } from "../../editor/context";
import { IconButton } from "@pixel/ui/IconButton";

export function OriginalImageCell(props: { image: PipelineImage }) {
  const e = useEditor();
  return (
    <th
      scope="col"
      data-image-id={props.image.id}
      class={`image-cell source-cell ${e.activeImage() === props.image.id ? "active-image" : ""}`}
    >
      <div class="image-column-heading">
        <button
          class="image-select"
          title={props.image.filename}
          onClick={() => e.setActiveImage(props.image.id)}
        >
          {props.image.filename}
        </button>
        <IconButton
          name="close"
          title={`Remove ${props.image.filename}`}
          onClick={() => e.removeImage(props.image.id)}
        />
      </div>
      <button
        class="stage-image original-image"
        aria-label={`Select ${props.image.filename}`}
        onClick={() => {
          e.setActiveImage(props.image.id);
          e.setSelected("source");
        }}
      >
        <img src={props.image.url} alt={`Original ${props.image.filename}`} />
        <span class="image-tag">ORIGINAL</span>
      </button>
      <div class="image-meta">
        <span>
          {props.image.width} × {props.image.height}
        </span>
        <span>Source image</span>
      </div>
    </th>
  );
}
