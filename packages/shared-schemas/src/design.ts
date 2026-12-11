import type { MesaId } from "./schemas.js";

export type MesaShapeKind = "circle" | "triangle" | "square" | "diamond" | "hexagon" | "star";

export interface MesaDesignMeta {
  mesaId: MesaId;
  numero: number;
  nombre: string;
  colorHex: string;
  softBgHex: string;
  shape: MesaShapeKind;
  shapeLabel: string;
}

/**
 * Codificación dual accesible (Paleta Okabe-Ito + Forma Geométrica) para Mesa 1 a Mesa 6.
 * Garantiza distinción inequívoca para daltonismo, pre-lectores NT1-1°B y proyección de aula.
 */
export const MESA_DESIGN: Record<MesaId, MesaDesignMeta> = {
  mesa_1: {
    mesaId: "mesa_1",
    numero: 1,
    nombre: "Mesa 1",
    colorHex: "#E69F00",
    softBgHex: "#FEF3C7",
    shape: "circle",
    shapeLabel: "Círculo",
  },
  mesa_2: {
    mesaId: "mesa_2",
    numero: 2,
    nombre: "Mesa 2",
    colorHex: "#56B4E9",
    softBgHex: "#E0F2FE",
    shape: "triangle",
    shapeLabel: "Triángulo",
  },
  mesa_3: {
    mesaId: "mesa_3",
    numero: 3,
    nombre: "Mesa 3",
    colorHex: "#009E73",
    softBgHex: "#D1FAE5",
    shape: "square",
    shapeLabel: "Cuadrado",
  },
  mesa_4: {
    mesaId: "mesa_4",
    numero: 4,
    nombre: "Mesa 4",
    colorHex: "#D97706",
    softBgHex: "#FFEDD5",
    shape: "diamond",
    shapeLabel: "Rombo",
  },
  mesa_5: {
    mesaId: "mesa_5",
    numero: 5,
    nombre: "Mesa 5",
    colorHex: "#0072B2",
    softBgHex: "#DBEAFE",
    shape: "hexagon",
    shapeLabel: "Hexágono",
  },
  mesa_6: {
    mesaId: "mesa_6",
    numero: 6,
    nombre: "Mesa 6",
    colorHex: "#CC79A7",
    softBgHex: "#FCE7F3",
    shape: "star",
    shapeLabel: "Estrella",
  },
};

export function renderMesaShapeSvg(mesaId: MesaId, sizePx = 24, strokeColor = "#1E293B"): string {
  const meta = MESA_DESIGN[mesaId];
  let shapeEl = "";
  switch (meta.shape) {
    case "circle":
      shapeEl = `<circle cx="16" cy="16" r="11" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.2" />`;
      break;
    case "triangle":
      shapeEl = `<polygon points="16,4 28,27 4,27" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round" />`;
      break;
    case "square":
      shapeEl = `<rect x="5" y="5" width="22" height="22" rx="3" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.2" />`;
      break;
    case "diamond":
      shapeEl = `<polygon points="16,3 29,16 16,29 3,16" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round" />`;
      break;
    case "hexagon":
      shapeEl = `<polygon points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.2" stroke-linejoin="round" />`;
      break;
    case "star":
      shapeEl = `<polygon points="16,3 19.7,11.2 28.6,12.1 21.8,18.1 23.8,27 16,22.3 8.2,27 10.2,18.1 3.4,12.1 12.3,11.2" fill="${meta.colorHex}" stroke="${strokeColor}" stroke-width="2.1" stroke-linejoin="round" />`;
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${sizePx}" height="${sizePx}" role="img" aria-label="${meta.nombre} · ${meta.shapeLabel}">${shapeEl}</svg>`;
}

export type ClassPhase = "inicio" | "exploracion" | "cierre";

export const CLASS_PHASES_META: Record<
  ClassPhase,
  { id: ClassPhase; paso: number; label: string; corta: string; descripcion: string }
> = {
  inicio: {
    id: "inicio",
    paso: 1,
    label: "1. Inicio",
    corta: "Inicio",
    descripcion: "Activación de conocimientos previos y lectura de consigna",
  },
  exploracion: {
    id: "exploracion",
    paso: 2,
    label: "2. Exploración",
    corta: "Exploración",
    descripcion: "Trabajo manipulativo en mesas y capturas ArUco",
  },
  cierre: {
    id: "cierre",
    paso: 3,
    label: "3. Cierre",
    corta: "Cierre",
    descripcion: "Síntesis colectiva, reflexión y celebración del curso",
  },
};

export const CLASS_PHASES_ORDER: readonly ClassPhase[] = ["inicio", "exploracion", "cierre"];
