// The wire format and the display code share the same fixed grid bounds.
export const coordinateOffset = 2 ** 19

export function checkPoint(x: number, z: number) {
  for (const axis of [x, z])
    if (!Number.isInteger(axis) || axis < -coordinateOffset || axis >= coordinateOffset)
      throw Error('COORDINATE')
}
