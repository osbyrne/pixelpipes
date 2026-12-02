import { createEffect } from "solid-js";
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
  disabled?: boolean;
  class?: string;
  onChange: (value: number) => void;
  onEditStart?: () => void;
  onEditEnd?: () => void;
};

export function EffectSlider(props: EffectSliderProps) {
  let inGesture = false;
  let thumbEl: HTMLDivElement | undefined;

  createEffect(
    () => props.value,
    (value) => {
      thumbEl?.querySelector("input")?.setAttribute("value", String(value));
    },
  );

  return (
    <Slider
      class={[
        "my-1.5 flex w-full flex-col data-[disabled]:opacity-48",
        props.class,
      ]}
      value={props.value}
      min={props.min}
      max={props.max}
      step={props.step}
      disabled={props.disabled}
      onValueChange={(next, details) => {
        if (typeof next !== "number") return;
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
      <SliderControl class="relative flex min-h-7 cursor-pointer touch-none items-center select-none data-[disabled]:cursor-not-allowed">
        <SliderTrack class="relative h-1.5 w-full rounded-full border border-border bg-surface liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)] liquid:shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)]">
          <SliderIndicator class="h-full rounded-full bg-primary" />
          <SliderThumb
            ref={thumbEl}
            id={props.id}
            aria-label={props.label}
            class="size-4.5 cursor-grab rounded-full border-[1.5px] border-primary bg-background shadow-[0_1px_4px_rgb(0_0_0/0.2)] transition-[scale,box-shadow] duration-150 ease-spring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground data-[dragging]:scale-[1.14] data-[dragging]:cursor-grabbing liquid:glass-thumb"
          />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
