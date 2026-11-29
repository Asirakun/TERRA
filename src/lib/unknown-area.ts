import type { Dataset } from './types';

export interface UnknownRegion {
  cells: number[];
  x: number;
  y: number;
  areaM2: number;
  referenceM: number;
}

/** Visual annotations only. Never replace missing DEM cells or modify the
 * analytical flood mask. Neighbour heights merely support the map overlay.
 */
export function unknownRegions(dataset: Dataset, elevations: number[]): UnknownRegion[] {
  const { width, height, cellSizeM: size, domain } = dataset;
  const remaining = new Set(domain.flatMap((value, i) => value === 3 ? [i] : []));
  const regions: UnknownRegion[] = [];
  const neighbours = (i: number) => [i % width ? i - 1 : -1, i % width < width - 1 ? i + 1 : -1,
    i >= width ? i - width : -1, i < width * (height - 1) ? i + width : -1].filter(n => n >= 0);
  while (remaining.size) {
    const first = remaining.values().next().value!;
    const cells = [first], support = new Set<number>(); remaining.delete(first);
    for (let cursor = 0; cursor < cells.length; cursor++) {
      for (const next of neighbours(cells[cursor])) {
        if (remaining.delete(next)) cells.push(next);
        else if (domain[next] !== 3 && Number.isFinite(elevations[next])) support.add(next);
      }
    }
    const referenceM = support.size ? [...support].reduce((sum, i) => sum + elevations[i], 0) / support.size / 1000 : 0;
    regions.push({ cells, areaM2: cells.length * size * size, referenceM,
      x: cells.reduce((sum, i) => sum + (i % width + .5) * size, 0) / cells.length,
      y: cells.reduce((sum, i) => sum + (Math.floor(i / width) + .5) * size, 0) / cells.length });
  }
  return regions;
}

/** The hatched exclusion mask stays visible above surrounding water. This is
 * an annotation height, not a measured elevation or a water-depth estimate.
 */
export function unknownMaskHeight(referenceM: number, waterM: number) {
  return Math.max(referenceM, waterM) + .06;
}
