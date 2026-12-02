type CaseDimensions = { width: number; height: number };
type ColumnGeometry = { columnCount: number; columnWidth: number; captionHeight: number; rowGap: number };

export function distributeCaseColumns<T extends CaseDimensions>(cases: readonly T[], geometry: ColumnGeometry): T[][] {
  const columns: T[][] = Array.from({ length: geometry.columnCount }, () => []);
  const heights = columns.map(() => 0);
  for (const work of cases) {
    let shortest = 0;
    for (let column = 1; column < columns.length; column++) {
      if (heights[column] < heights[shortest]) shortest = column;
    }
    columns[shortest].push(work);
    // Use the preview's 9:16 cap, not the full height of a long original image.
    heights[shortest] += geometry.columnWidth * Math.min(work.height / work.width, 16 / 9) + geometry.captionHeight + geometry.rowGap;
  }
  return columns;
}
