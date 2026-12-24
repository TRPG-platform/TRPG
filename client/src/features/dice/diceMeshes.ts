export type Vector = readonly [number, number, number];

const PHI = (1 + Math.sqrt(5)) / 2;

export const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vector, factor: number): Vector => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];
export const subtract = (a: Vector, b: Vector): Vector => add(a, scale(b, -1));
export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vector) => Math.hypot(...a);
const normalize = (a: Vector) => scale(a, 1 / length(a));

interface Face {
  vertices: Vector[];
  center: Vector;
  normal: Vector;
  horizontal: Vector;
  vertical: Vector;
  markSize: number;
  value: number;
}

function makeFace(vertices: Vector[], normal: Vector, value: number): Face {
  const center = scale(vertices.reduce(add), 1 / vertices.length);
  // Keep the marks aligned with an edge rather than a window axis.
  const relative = normalize(subtract(vertices[0], center));
  const tangent = cross(normal, relative);
  const angleOf = (point: Vector) => {
    const delta = subtract(point, center);
    return Math.atan2(dot(delta, tangent), dot(delta, relative));
  };
  vertices.sort((a, b) => angleOf(a) - angleOf(b));
  // Orient printed marks parallel to the longest edge on the face.
  const edges = vertices.map((point, index) =>
    subtract(vertices[(index + 1) % vertices.length], point),
  );
  const horizontal = normalize(edges.reduce((a, b) => (length(a) >= length(b) ? a : b)));
  const vertical = cross(normal, horizontal);
  const markSize = Math.min(
    ...vertices.map((point, index) => {
      const offset = subtract(center, point);
      return length(cross(offset, normalize(edges[index])));
    }),
  );
  return { vertices, center, normal, horizontal, vertical, markSize, value };
}

function makeFaces(input: Vector[]): Face[] {
  const radius = Math.max(...input.map(length));
  const points = input.map((point) => scale(point, 1 / radius));
  const faces = new Map<string, Face>();
  const epsilon = 0.00001;

  // A face is a supporting plane of the solid. Group coplanar vertices so
  // square, pentagonal and kite faces are drawn as single surfaces.
  for (let i = 0; i < points.length - 2; i++) {
    for (let j = i + 1; j < points.length - 1; j++) {
      for (let k = j + 1; k < points.length; k++) {
        const origin = points[i];
        const perpendicular = cross(subtract(points[j], origin), subtract(points[k], origin));
        if (length(perpendicular) < epsilon) continue;
        let normal = normalize(perpendicular);
        const distances = points.map((point) => dot(normal, subtract(point, origin)));
        if (
          distances.some((value) => value > epsilon) &&
          distances.some((value) => value < -epsilon)
        )
          continue;
        if (distances.some((value) => value > epsilon)) normal = scale(normal, -1);

        const indices = distances.flatMap((value, index) =>
          Math.abs(value) < epsilon ? [index] : [],
        );
        const key = indices.join(',');
        if (faces.has(key)) continue;

        faces.set(
          key,
          makeFace(
            indices.map((index) => points[index]),
            normal,
            faces.size + 1,
          ),
        );
      }
    }
  }
  return [...faces.values()];
}

// The polar dual puts one vertex on each supporting plane of the original.
function dual(points: Vector[]) {
  return makeFaces(points).map(({ normal, center }) => scale(normal, 1 / dot(normal, center)));
}

const signs = [-1, 1];
const tetrahedron: Vector[] = [
  [1, 1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, -1, -1],
];
const cube: Vector[] = signs.flatMap((x) =>
  signs.flatMap((y) => signs.map((z): Vector => [x, y, z])),
);
const octahedron: Vector[] = signs.flatMap((s): Vector[] => [
  [s, 0, 0],
  [0, s, 0],
  [0, 0, s],
]);
const icosahedron: Vector[] = signs.flatMap((a) =>
  signs.flatMap((b): Vector[] => [
    [0, a, b * PHI],
    [a, b * PHI, 0],
    [b * PHI, 0, a],
  ]),
);

const pentagonalAntiprism: Vector[] = signs.flatMap((sign) =>
  Array.from({ length: 5 }, (_, index): Vector => {
    const angle = ((index * 2 + (sign > 0 ? 1 : 0)) * Math.PI) / 5;
    return [Math.cos(angle), Math.sin(angle), sign * 0.33];
  }),
);

const d6 = makeFaces(cube).map((face) => {
  const [x, y, z] = face.normal;
  const value = z ? (z > 0 ? 1 : 6) : x ? (x > 0 ? 3 : 4) : y > 0 ? 2 : 5;
  return { ...face, value };
});

function makeRoundDie(count: number): Face[] {
  // Evenly space the face normals over a sphere, then intersect their tangent planes.
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const normals = Array.from({ length: count }, (_, index): Vector => {
    const z = 1 - (2 * (index + 0.5)) / count;
    const radius = Math.sqrt(1 - z * z);
    const angle = index * goldenAngle;
    return [radius * Math.cos(angle), radius * Math.sin(angle), z];
  });
  const polygons = normals.map((normal) => {
    const horizontal = normalize(cross(normal, [0, 0, 1]));
    const vertical = cross(normal, horizontal);
    let points = [
      add(normal, add(scale(horizontal, -2), scale(vertical, -2))),
      add(normal, add(scale(horizontal, 2), scale(vertical, -2))),
      add(normal, add(scale(horizontal, 2), scale(vertical, 2))),
      add(normal, add(scale(horizontal, -2), scale(vertical, 2))),
    ];
    for (const neighbor of normals) {
      if (neighbor === normal) continue;
      points = points.flatMap((point, index) => {
        const next = points[(index + 1) % points.length];
        const a = dot(neighbor, point) - 1;
        const b = dot(neighbor, next) - 1;
        const clipped: Vector[] = [];
        if (a <= 0) clipped.push(point);
        if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
          clipped.push(add(point, scale(subtract(next, point), a / (a - b))));
        }
        return clipped;
      });
    }
    return points;
  });
  const radius = Math.max(...polygons.flat().map(length));
  return polygons.map((points, index) =>
    makeFace(
      points.map((point) => scale(point, 1 / radius)),
      normals[index],
      ((index * 37) % count) + 1,
    ),
  );
}

export const diceMeshes = new Map<number, Face[]>([
  [4, makeFaces(tetrahedron)],
  [6, d6],
  [8, makeFaces(octahedron)],
  [10, makeFaces(dual(pentagonalAntiprism))],
  [12, makeFaces(dual(icosahedron))],
  [20, makeFaces(icosahedron)],
  [100, makeRoundDie(100)],
]);
