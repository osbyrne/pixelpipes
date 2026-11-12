export function histogramPaths(bins: number[][]): string[] {
  const max = Math.max(1, ...bins.flat());
  return bins.map(
    (channel) =>
      "M0 75 " +
      channel
        .map(
          (count, i) =>
            `${((i / 63) * 240).toFixed(1)} ${(75 - Math.sqrt(count / max) * 69).toFixed(1)}`,
        )
        .join(" ") +
      " L240 75Z",
  );
}
