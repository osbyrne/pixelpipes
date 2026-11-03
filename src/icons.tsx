const paths: Record<string, string> = {
  arrow: "M7 17 17 7M7 7h10v10",
  chevron: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  close: "m6 6 12 12M6 18 18 6",
  check: "m5 12 4 4L19 6",
  sun: "M12 3V1m0 22v-2M3 12H1m22 0h-2M4.2 4.2l1.4 1.4m12.8 12.8 1.4 1.4m0-15.6-1.4 1.4M5.6 18.4l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
  contrast:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m0-15 4 3m-4 1 7 4m-7 0 5 3",
  thermometer: "M9 14.5V5a3 3 0 0 1 6 0v9.5a5 5 0 1 1-6 0ZM12 8v10",
  grain: "M4 4h1m6 1h1m6-2h1M7 10h1m8 0h1M3 16h1m7 1h1m7-2h1M6 22h1m10-1h1",
  circle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  droplet: "M12 3s7 8 7 12a7 7 0 0 1-14 0c0-4 7-12 7-12Z",
  image: "M4 3h16v18H4zM4 16l5-5 4 4 3-3 4 4M9 7h.01",
  layers: "m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5",
  pipeline: "M5 5h5v5H5zM14 14h5v5h-5zM10 7h6v7M7 10v7h7",
  folder: "M3 6h7l2 2h9v12H3z",
  history: "M3 10a9 9 0 1 1 0 5M3 4v6h6M12 7v5l3 2",
  undo: "M3 10h10a7 7 0 0 1 0 14M3 10l6-6M3 10l6 6",
  redo: "M21 10H11a7 7 0 0 0 0 14m10-14-6-6m6 6-6 6",
  export: "M12 15V3m-4 4 4-4 4 4M4 14v7h16v-7",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  fit: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
  pointer: "m5 3 14 9-7 1-3 7L5 3Z",
  hand: "M8 11V5a2 2 0 0 1 4 0v6-8a2 2 0 0 1 4 0v8-6a2 2 0 0 1 4 0v10c0 5-3 7-7 7-3 0-5-2-7-5l-3-5c-1-2 2-4 3-2l2 2",
  split: "M12 3v18M8 5H3v14h5m8-14h5v14h-5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  settings:
    "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  help: "M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  download: "M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4",
  search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  refresh: "M20 7a9 9 0 1 0 1 8M20 2v5h-5",
  up: "m6 15 6-6 6 6",
};
export function Icon(props: { name: string; size?: number }) {
  return (
    <svg
      width={props.size || 18}
      height={props.size || 18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={paths[props.name] || paths.circle} />
    </svg>
  );
}
