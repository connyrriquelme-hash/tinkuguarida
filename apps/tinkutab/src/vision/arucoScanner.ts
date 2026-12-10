import { matchAruco4x4, type ArucoMatch } from "@tinkuaula/shared-schemas";

export interface DetectedArucoMarker extends ArucoMatch {
  bounds: { x: number; y: number; size: number };
}

/**
 * Detector ligero de marcadores ArUco 4x4 (6x6 con borde negro) en navegador puro
 * sobre ImageData de Canvas 2D.
 * Funciona 100% offline sin depender de CDNs ni WASM pesado (ideal para móviles y M5Stack TAB5),
 * y detecta marcadores alineados en el visor central guiado de TinkuTab con tolerancia de escala.
 */
export function scanArucoInRoi(imageData: ImageData): DetectedArucoMarker | null {
  const { width, height, data } = imageData;
  if (width < 48 || height < 48) return null;

  // Convertir a luminancia en un arreglo plano
  const gray = new Uint8Array(width * height);
  let sum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = (data[i]! * 77 + data[i + 1]! * 150 + data[i + 2]! * 29) >> 8;
    gray[p] = lum;
    sum += lum;
  }
  const globalMean = sum / gray.length;

  // Buscar la caja contenedora de píxeles oscuros dentro de la ROI central
  const marginX = Math.floor(width * 0.08);
  const marginY = Math.floor(height * 0.08);
  const threshold = Math.max(40, Math.min(200, globalMean * 0.88));

  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  let darkCount = 0;

  for (let y = marginY; y < height - marginY; y++) {
    const rowOff = y * width;
    for (let x = marginX; x < width - marginX; x++) {
      if ((gray[rowOff + x] ?? 255) < threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        darkCount++;
      }
    }
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  if (darkCount < 100 || boxW < 30 || boxH < 30) return null;

  // Probar dos candidatos: bounding box detectada (si es aproximadamente cuadrada) y recorte central estándar
  const candidates: { x: number; y: number; size: number }[] = [];
  const aspect = boxW / Math.max(1, boxH);
  if (aspect >= 0.72 && aspect <= 1.38) {
    const size = Math.round((boxW + boxH) / 2);
    candidates.push({
      x: Math.max(0, Math.round(minX + (boxW - size) / 2)),
      y: Math.max(0, Math.round(minY + (boxH - size) / 2)),
      size,
    });
  }

  const minDim = Math.min(width, height);
  for (const ratio of [0.74, 0.58]) {
    const size = Math.round(minDim * ratio);
    candidates.push({
      x: Math.round((width - size) / 2),
      y: Math.round((height - size) / 2),
      size,
    });
  }

  for (const cand of candidates) {
    if (cand.x + cand.size > width || cand.y + cand.size > height || cand.size < 24) continue;
    const match = sampleAndDecode6x6(gray, width, cand.x, cand.y, cand.size);
    if (match) {
      return {
        ...match,
        bounds: cand,
      };
    }
  }

  return null;
}

function sampleAndDecode6x6(
  gray: Uint8Array,
  stride: number,
  startX: number,
  startY: number,
  size: number
): ArucoMatch | null {
  const cell = size / 6;
  const cellMeans: number[] = [];

  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const cx0 = Math.floor(startX + (c + 0.25) * cell);
      const cx1 = Math.max(cx0 + 1, Math.floor(startX + (c + 0.75) * cell));
      const cy0 = Math.floor(startY + (r + 0.25) * cell);
      const cy1 = Math.max(cy0 + 1, Math.floor(startY + (r + 0.75) * cell));

      let sum = 0;
      let count = 0;
      for (let y = cy0; y < cy1; y++) {
        const off = y * stride;
        for (let x = cx0; x < cx1; x++) {
          sum += gray[off + x] ?? 0;
          count++;
        }
      }
      cellMeans.push(count > 0 ? sum / count : 0);
    }
  }

  // Umbral local adaptativo (promedio de mínimo y máximo de las 36 celdas)
  let minVal = 255;
  let maxVal = 0;
  for (const v of cellMeans) {
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  // Requerir contraste real (evita falsos positivos sobre fondos planos)
  if (maxVal - minVal < 48) return null;
  const localThresh = (minVal + maxVal) / 2;

  // Verificar borde negro ArUco (las 20 celdas exteriores deben ser 0 = negro, tolerando máx 1 celda por brillo)
  let borderErrors = 0;
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const isBorder = r === 0 || r === 5 || c === 0 || c === 5;
      if (isBorder && (cellMeans[r * 6 + c] ?? 0) >= localThresh) {
        borderErrors++;
        if (borderErrors > 1) return null;
      }
    }
  }

  // Extraer los 16 bits interiores 4x4
  const bits4x4: number[] = [];
  for (let r = 1; r <= 4; r++) {
    for (let c = 1; c <= 4; c++) {
      bits4x4.push((cellMeans[r * 6 + c] ?? 0) >= localThresh ? 1 : 0);
    }
  }

  return matchAruco4x4(bits4x4, 1);
}
