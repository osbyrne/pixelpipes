import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/solid/slider";

export type EffectSliderProps = {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  class?: string;
  onChange: (value: number) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
};

export function EffectSlider(props: EffectSliderProps) {
  let inGesture = false;

  return (
    <Slider
      class={`ui-slider ${props.class ?? ""}`}
      value={props.value}
      min={props.min}
      max={props.max}
      step={props.step}
      onValueChange={(next, details) => {
        const continuous =
          details.reason === "drag" || details.reason === "step-key";
        if (continuous) {
          if (!inGesture) {
            inGesture = true;
            props.onEditStart?.();
          }
          props.onChange(next);
        } else {
          if (inGesture) {
            inGesture = false;
            props.onEditEnd?.();
          }
          props.onChange(next);
        }
      }}
      onValueCommit={() => {
        if (inGesture) {
          inGesture = false;
          props.onEditEnd?.();
        }
      }}
    >
      <SliderControl class="ui-slider-control">
        <SliderTrack class="ui-slider-track">
          <SliderIndicator class="ui-slider-indicator" />
          <SliderThumb
            id={props.id}
            class="ui-slider-thumb"
            aria-label={props.label}
          />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
