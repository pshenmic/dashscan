const stepX = 51.399;
const stepY = 51.3703;
const offsetX = 0.156;
const offsetY = 0.927;

function gridColumns(width: number, lane?: number) {
  const left = Math.ceil(((1440 - width) / 2 + 32 - offsetX) / stepX);
  const right = Math.floor(((1440 + width) / 2 - 32 - offsetX) / stepX);
  const count = right - left + 1;
  return {
    firstColumn:
      lane === undefined ? left : left + Math.floor((count * lane) / 3),
    lastColumn:
      lane === undefined
        ? right
        : left + Math.floor((count * (lane + 1)) / 3) - 1,
  };
}

export function gridSignalBounds(width: number, lane: number) {
  const { firstColumn, lastColumn } = gridColumns(width, lane);
  return {
    left: firstColumn * stepX + offsetX - 2,
    width: Math.max(0, (lastColumn - firstColumn) * stepX + 4),
  };
}

export const gridSignalMotion = {
  duration: 9600,
  stagger: 3200,
  travel: 640,
  trail: 160,
  fadeAt: 0.95,
  opacity: 0.24,
};

export function gridSignalFrames(): Keyframe[] {
  const { travel, trail, fadeAt, opacity } = gridSignalMotion;
  return [
    { offset: 0, opacity: 0, strokeDashoffset: trail },
    { offset: 0.08, opacity },
    { offset: 0.8, opacity },
    { offset: fadeAt, opacity: 0, strokeDashoffset: trail - travel },
    { offset: 1, opacity: 0, strokeDashoffset: trail - travel },
  ];
}

export function gridSignalRoute({
  top,
  height,
  width,
  seed,
  upward,
  lane,
}: {
  top: number;
  height: number;
  width: number;
  seed: number;
  upward: boolean;
  lane?: number;
}) {
  const { firstColumn, lastColumn } = gridColumns(width, lane);
  const firstRow = Math.ceil((top - offsetY) / stepY);
  const lastRow = Math.floor((top + height - offsetY) / stepY);
  if (lastRow <= firstRow || lastColumn <= firstColumn) return [];

  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const direction = upward ? -1 : 1;
  let column =
    firstColumn + Math.floor(random() * (lastColumn - firstColumn + 1));
  let row = upward ? lastRow : firstRow;
  const points = [
    { x: column * stepX + offsetX, y: row * stepY + offsetY - top },
  ];
  const addPoint = () =>
    points.push({
      x: column * stepX + offsetX,
      y: row * stepY + offsetY - top,
    });
  const endRow = upward ? firstRow : lastRow;
  let progress = 0;
  while (row !== endRow) {
    const side =
      column === firstColumn
        ? 1
        : column === lastColumn
          ? -1
          : random() < 0.5
            ? -1
            : 1;
    if (progress === 2 || (progress > 2 && random() < 0.15)) {
      column += side;
      addPoint();
      row += direction;
      addPoint();
      column -= side;
      addPoint();
      row -= direction;
      addPoint();
    } else if (random() < 0.75) {
      const distance = 1 + Math.floor(random() * 3);
      column = Math.max(
        firstColumn,
        Math.min(lastColumn, column + side * distance),
      );
      addPoint();
    }
    row += direction;
    addPoint();
    progress += 1;
  }
  return points;
}
