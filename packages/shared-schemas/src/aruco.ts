import type { MesaId } from "./schemas.js";

/**
 * Diccionario ArUco 4x4 completo (DICT_4X4_50, IDs 0..49).
 * Particionamiento libre de colisiones en TinkuAula:
 * - IDs 0..25: Tarjetas / fichas manipulativas de experiencias pedagógicas.
 * - IDs 26..49: Marcadores fiduciales exclusivos de las 4 esquinas por mesa (Mesa 1 a Mesa 6).
 */
export const ACTIVITY_ARUCO_MAX_ID = 25;

export const MESA_CORNER_MARKERS: Record<
  MesaId,
  { tl: number; tr: number; bl: number; br: number }
> = {
  mesa_1: { tl: 26, tr: 27, bl: 28, br: 29 },
  mesa_2: { tl: 30, tr: 31, bl: 32, br: 33 },
  mesa_3: { tl: 34, tr: 35, bl: 36, br: 37 },
  mesa_4: { tl: 38, tr: 39, bl: 40, br: 41 },
  mesa_5: { tl: 42, tr: 43, bl: 44, br: 45 },
  mesa_6: { tl: 46, tr: 47, bl: 48, br: 49 },
};

export function getMesaCornerMarkers(mesaId: MesaId): {
  tl: number;
  tr: number;
  bl: number;
  br: number;
} {
  return MESA_CORNER_MARKERS[mesaId];
}

export const ARUCO_4X4_DICT: readonly (readonly number[])[] = [
  // 0
  [1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0],
  // 1
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 0],
  // 2
  [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1],
  // 3
  [1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 1, 0],
  // 4
  [0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1],
  // 5
  [1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0],
  // 6
  [0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1],
  // 7
  [1, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0],
  // 8
  [0, 0, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0],
  // 9
  [1, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0],
  // 10
  [0, 1, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1],
  // 11
  [1, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1],
  // 12
  [0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 0, 0],
  // 13
  [1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0],
  // 14
  [0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 1],
  // 15
  [1, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0],
  // 16
  [1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1],
  // 17
  [0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0],
  // 18
  [1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1],
  // 19
  [0, 0, 1, 1, 1, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0],
  // 20
  [1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1],
  // 21
  [0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0],
  // 22
  [0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0],
  // 23
  [1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1],
  // 24
  [0, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1],
  // 25
  [1, 0, 1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0],
  // 26 (Mesa 1 TL)
  [1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0],
  // 27 (Mesa 1 TR)
  [0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1],
  // 28 (Mesa 1 BL)
  [0, 1, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 0],
  // 29 (Mesa 1 BR)
  [1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1],
  // 30 (Mesa 2 TL)
  [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1],
  // 31 (Mesa 2 TR)
  [1, 1, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0],
  // 32 (Mesa 2 BL)
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 1],
  // 33 (Mesa 2 BR)
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1],
  // 34 (Mesa 3 TL)
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0],
  // 35 (Mesa 3 TR)
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1],
  // 36 (Mesa 3 BL)
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 0],
  // 37 (Mesa 3 BR)
  [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0],
  // 38 (Mesa 4 TL)
  [0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1],
  // 39 (Mesa 4 TR)
  [0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0],
  // 40 (Mesa 4 BL)
  [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1],
  // 41 (Mesa 4 BR)
  [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0],
  // 42 (Mesa 5 TL)
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 0, 1],
  // 43 (Mesa 5 TR)
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 0],
  // 44 (Mesa 5 BL)
  [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1],
  // 45 (Mesa 5 BR)
  [0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0],
  // 46 (Mesa 6 TL)
  [0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 1],
  // 47 (Mesa 6 TR)
  [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 1, 1],
  // 48 (Mesa 6 BL)
  [0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1],
  // 49 (Mesa 6 BR)
  [0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0],
];

export interface ArucoMatch {
  id: number;
  rotationDeg: 0 | 90 | 180 | 270;
  hammingDistance: number;
  confidence: number;
}

/**
 * Devuelve la matriz 6x6 (0 = negro, 1 = blanco) incluyendo el borde negro ArUco.
 */
export function getArucoMatrix6x6(id: number): number[][] {
  const safeId = ((id % ARUCO_4X4_DICT.length) + ARUCO_4X4_DICT.length) % ARUCO_4X4_DICT.length;
  const bits = ARUCO_4X4_DICT[safeId]!;
  const grid: number[][] = Array.from({ length: 6 }, () => Array<number>(6).fill(0));
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      grid[r + 1]![c + 1] = bits[r * 4 + c] ?? 0;
    }
  }
  return grid;
}

/**
 * Rota una matriz 4x4 (arreglo plano de 16 bits) 90 grados en sentido horario.
 */
export function rotateBits4x4(bits: readonly number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[c * 4 + (3 - r)] = bits[r * 4 + c] ?? 0;
    }
  }
  return out;
}

/**
 * Empareja 16 bits muestreados del interior 4x4 contra DICT_4X4_50 tolerando
 * hasta `maxHamming` errores de bit en cualquiera de las 4 rotaciones.
 */
export function matchAruco4x4(bits4x4: readonly number[], maxHamming = 1): ArucoMatch | null {
  if (bits4x4.length !== 16) return null;

  const rotations: { deg: 0 | 90 | 180 | 270; bits: readonly number[] }[] = [
    { deg: 0, bits: bits4x4 },
  ];
  let curr = [...bits4x4];
  for (const deg of [90, 180, 270] as const) {
    curr = rotateBits4x4(curr);
    rotations.push({ deg, bits: curr });
  }

  let best: ArucoMatch | null = null;
  for (let id = 0; id < ARUCO_4X4_DICT.length; id++) {
    const pattern = ARUCO_4X4_DICT[id]!;
    for (const rot of rotations) {
      let dist = 0;
      for (let i = 0; i < 16; i++) {
        if ((rot.bits[i] ?? 0) !== (pattern[i] ?? 0)) {
          dist++;
          if (dist > maxHamming) break;
        }
      }
      if (dist <= maxHamming && (!best || dist < best.hammingDistance)) {
        best = {
          id,
          rotationDeg: rot.deg,
          hammingDistance: dist,
          confidence: Number((1 - dist / 16).toFixed(2)),
        };
      }
    }
  }
  return best;
}

/**
 * Genera el marcado SVG vectorial nítido (sin antialiasing borroso) de un marcador ArUco 4x4
 * con zona silenciosa blanca alrededor, listo para impresión Carta/A4 o vista previa.
 */
export function renderArucoSvg(id: number, sizePx = 96): string {
  const matrix = getArucoMatrix6x6(id);
  const rects: string[] = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      if (matrix[r]?.[c] === 0) {
        rects.push(`<rect x="${c + 0.5}" y="${r + 0.5}" width="1.02" height="1.02" fill="#000000" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 7" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="Marcador ArUco 4x4 ID ${id}"><rect x="0" y="0" width="7" height="7" fill="#FFFFFF" />${rects.join("")}</svg>`;
}
