import * as stylex from "@stylexjs/stylex";

const styles = stylex.create({
  slider: { accentColor: "var(--pixel-accent)" },
});

export type EffectSliderProps = {
  id: string;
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
  return (
    <input
      {...stylex.attrs(styles.slider)}
      id={props.id}
      class={props.class}
      aria-label={props.label}
      type="range"
      min={props.min}
      max={props.max}
      step={props.step}
      value={props.value}
      onPointerDown={() => props.onEditStart?.()}
      onPointerUp={() => props.onEditEnd?.()}
      onPointerCancel={() => props.onEditEnd?.()}
      onKeyDown={(event) => {
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
          props.onEditStart?.();
      }}
      onKeyUp={() => props.onEditEnd?.()}
      onBlur={() => props.onEditEnd?.()}
      onInput={(event) => props.onChange(Number(event.currentTarget.value))}
    />
  );
}
