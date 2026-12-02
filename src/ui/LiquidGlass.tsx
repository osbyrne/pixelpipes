import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  omit,
  onCleanup,
  Show,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import {
  createDisplacementMap,
  supportsRefraction,
} from "../lib/liquid-glass";

export type LiquidGlassOptics = {
  enabled: boolean;
  refraction: number;
  blur: number;
  opacity: number;
};

export const DEFAULT_LIQUID_GLASS_OPTICS: LiquidGlassOptics = {
  enabled: true,
  refraction: 50,
  blur: 8,
  opacity: 58,
};

const LiquidGlassContext = createContext<Accessor<LiquidGlassOptics>>(
  () => DEFAULT_LIQUID_GLASS_OPTICS,
);

/** Supplies reactive glass optics to descendant `LiquidGlass` surfaces. */
export function LiquidGlassProvider(
  props: ParentProps<{ value: Accessor<LiquidGlassOptics> }>,
) {
  return (
    <LiquidGlassContext value={props.value}>
      {props.children}
    </LiquidGlassContext>
  );
}

export type LiquidGlassProps = ParentProps<
  Omit<JSX.HTMLAttributes<HTMLDivElement>, "children" | "style"> & {
    /** Corner radius in px. Default 999 (pill). */
    radius?: number;
    /** Rim band that bends light, in px. */
    bevelDepth?: number;
    /** Chromatic aberration spread in px; 0 disables it. */
    aberration?: number;
    /** Optional per-surface overrides for context optics. */
    enabled?: boolean;
    refraction?: number;
    blur?: number;
    opacity?: number;
    /** Position as an absolute background layer instead of relative flow container. */
    layer?: boolean;
    style?: JSX.CSSProperties;
  }
>;

type DisplacementMap = {
  url: string;
  width: number;
  height: number;
  version: number;
};

// Keep one colour channel (and alpha) of a displaced pass.
const channelMatrix = {
  red: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
  green: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
  blue: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
};

const tint = (percent: number) =>
  `color-mix(in srgb, var(--background) ${percent}%, transparent)`;

/**
 * Liquid glass surface, ported from WikiGems. A Snell's-law displacement map
 * bends whatever sits behind the element through an SVG filter used as
 * `backdrop-filter`, so the glass is always live. Chromium refracts; WebKit
 * and Gecko get frosted glass; disabled (or reduced transparency) gives a
 * solid surface.
 */
export function LiquidGlass(props: LiquidGlassProps) {
  const rest = omit(
    props,
    "children",
    "class",
    "radius",
    "bevelDepth",
    "aberration",
    "enabled",
    "refraction",
    "blur",
    "opacity",
    "layer",
    "style",
  );
  const contextOptics = useContext(LiquidGlassContext);
  const enabled = () => props.enabled ?? contextOptics().enabled;
  const optics = createMemo(() => {
    const current = contextOptics();
    return {
      refraction: props.refraction ?? current.refraction,
      blur: props.blur ?? current.blur,
      opacity: props.opacity ?? current.opacity,
    };
  });
  const radius = () => props.radius ?? 999;
  const bevelDepth = () => props.bevelDepth ?? 14;
  const aberration = () => props.aberration ?? 4;
  const id = createUniqueId().replace(/[^\w-]/g, "");
  const refracts = supportsRefraction();
  const live = createMemo(() => enabled() && refracts);
  let root: HTMLDivElement | undefined;
  let current: DisplacementMap | null = null;
  const [size, setSize] = createSignal({ width: 0, height: 0 });
  const [map, setMap] = createSignal<DisplacementMap | null>(null);

  createEffect(live, (isLive) => {
    if (!root || !isLive || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      // Border box, so the map matches the backdrop-filter layer.
      const box = entry.borderBoxSize?.[0];
      setSize({
        width: Math.round(box?.inlineSize ?? entry.contentRect.width),
        height: Math.round(box?.blockSize ?? entry.contentRect.height),
      });
    });
    observer.observe(root);
    return () => observer.disconnect();
  });

  createEffect(
    () => ({
      live: live(),
      size: size(),
      radius: radius(),
      bevelDepth: bevelDepth(),
    }),
    ({ live, size, radius, bevelDepth }) => {
      if (!live || size.width <= 1 || size.height <= 1) return;
      let cancelled = false;
      void createDisplacementMap({
        width: size.width,
        height: size.height,
        radius: Math.min(radius, size.width / 2, size.height / 2),
        bevelDepth: Math.min(bevelDepth, Math.min(size.width, size.height) / 2),
        dpr: Math.min(window.devicePixelRatio || 1, 2),
      })
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          if (current) URL.revokeObjectURL(current.url);
          current = { url, ...size, version: (current?.version ?? 0) + 1 };
          setMap(current);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    },
  );

  createEffect(live, (isLive) => {
    if (isLive) return;
    if (current) URL.revokeObjectURL(current.url);
    current = null;
    setMap(null);
  });

  onCleanup(() => {
    if (current) URL.revokeObjectURL(current.url);
  });

  const scale = () => Math.round(optics().refraction * 0.96);
  const mode = createMemo(() =>
    !enabled() ? "solid" : !refracts ? "frost" : map() ? "refract" : "loading",
  );

  const refraction = createMemo(() => {
    const activeMap = map();
    if (!activeMap || mode() !== "refract") return null;
    return {
      id: `lg-${id}-${activeMap.version}-${scale()}-${aberration()}-${optics().blur}`,
      map: activeMap,
      scale: scale(),
      aberration: aberration(),
      frost: optics().blur / 10,
    };
  });

  const material = createMemo((): JSX.CSSProperties => {
    const value = optics();
    const filter = refraction();
    if (mode() === "solid") {
      return { background: "var(--background)", "backdrop-filter": "none" };
    }
    if (filter) {
      return {
        background: tint(Math.round(value.opacity * 0.6)),
        "backdrop-filter": `url(#${filter.id}) blur(0.5px) saturate(1.85) brightness(1.02)`,
      };
    }
    return {
      background: tint(value.opacity),
      "backdrop-filter": `blur(${value.blur}px) saturate(1.4)`,
    };
  });

  return (
    <div
      {...rest}
      ref={root}
      data-glass={mode()}
      class={[
        props.layer ? "pointer-events-none absolute inset-0 z-0" : "relative",
        "overflow-hidden",
        props.class,
      ]}
      style={{
        "border-radius": `${radius()}px`,
        ...material(),
        "-webkit-backdrop-filter": material()["backdrop-filter"],
        ...props.style,
      }}
    >
      <Show when={refraction()} keyed>
        {(filter) => <RefractionFilter {...filter} />}
      </Show>
      {props.children}
    </div>
  );
}

/** Refractive glass backing layer placed behind floating island controls. */
export function LiquidGlassLayer(props: {
  radius?: number;
  bevelDepth?: number;
  aberration?: number;
  class?: JSX.ClassValue;
}) {
  return (
    <LiquidGlass
      layer
      aria-hidden="true"
      radius={props.radius ?? 999}
      bevelDepth={props.bevelDepth}
      aberration={props.aberration}
      class={props.class}
    />
  );
}

/** A refractive pill container for prominent call-to-action buttons. */
export function LiquidAction(
  props: ParentProps<{ class?: JSX.ClassValue; radius?: number }>,
) {
  return (
    <LiquidGlass
      radius={props.radius ?? 999}
      class={[
        "z-[2] shrink-0 border border-[color-mix(in_srgb,var(--foreground)_15%,transparent)] shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_2px_8px_rgb(0_0_0/0.12)]",
        props.class,
      ]}
    >
      {props.children}
    </LiquidGlass>
  );
}

function RefractionFilter(props: {
  id: string;
  map: DisplacementMap;
  scale: number;
  aberration: number;
  frost: number;
}) {
  const pad = Math.ceil(props.scale + props.aberration + 4);
  const px = (pad / Math.max(1, props.map.width)) * 100;
  const py = (pad / Math.max(1, props.map.height)) * 100;
  const displace = (amount: number, result: string) => (
    <feDisplacementMap
      in="SourceGraphic"
      in2="map"
      scale={amount}
      xChannelSelector="R"
      yChannelSelector="G"
      result={result}
    />
  );
  const channel = (input: string, color: keyof typeof channelMatrix) => (
    <feColorMatrix
      in={input}
      type="matrix"
      values={channelMatrix[color]}
      result={color}
    />
  );

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      class="pointer-events-none absolute size-0 overflow-hidden"
    >
      <filter
        id={props.id}
        color-interpolation-filters="sRGB"
        x={`-${px.toFixed(3)}%`}
        y={`-${py.toFixed(3)}%`}
        width={`${(100 + 2 * px).toFixed(3)}%`}
        height={`${(100 + 2 * py).toFixed(3)}%`}
      >
        <feImage
          href={props.map.url}
          x="0"
          y="0"
          width={props.map.width}
          height={props.map.height}
          result="map"
          preserveAspectRatio="none"
        />
        <Show
          when={props.aberration > 0}
          fallback={displace(props.scale, "rgb")}
        >
          {displace(props.scale + props.aberration, "dispR")}
          {channel("dispR", "red")}
          {displace(props.scale, "dispG")}
          {channel("dispG", "green")}
          {displace(Math.max(0, props.scale - props.aberration), "dispB")}
          {channel("dispB", "blue")}
          <feBlend in="red" in2="green" mode="screen" result="rg" />
          <feBlend in="rg" in2="blue" mode="screen" result="rgb" />
        </Show>
        <feGaussianBlur in="rgb" stdDeviation={props.frost} />
      </filter>
    </svg>
  );
}
