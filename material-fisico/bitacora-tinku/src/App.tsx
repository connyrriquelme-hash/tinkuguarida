import { useMemo, useState } from "react";
import {
  getAreaById,
  getAreasForNivel,
  getMisionById,
  getMisionesFor,
  MESAS_AULA,
  NIVELES_EDUCATIVOS,
  renderArucoSvg,
  type AreaCurricularId,
  type MesaId,
  type NivelEducativo,
} from "@tinkuaula/shared-schemas";

type PaperSize = "letter" | "a4";
type PrintUdlStyle = "estandar" | "pictogramas" | "lectura_facil";

const CORNER_MARKERS = {
  tl: 28,
  tr: 29,
  bl: 30,
  br: 31,
};

export function App() {
  const [nivel, setNivel] = useState<NivelEducativo>("NT2");
  const areas = useMemo(() => getAreasForNivel(nivel), [nivel]);
  const [areaId, setAreaId] = useState<AreaCurricularId>("exploracion_entorno_natural");
  const misiones = useMemo(() => getMisionesFor(nivel, areaId), [nivel, areaId]);
  const [missionId, setMissionId] = useState<string>("parv-entorno-bosque");
  const [mesaId, setMesaId] = useState<MesaId>("mesa_1");
  const [paperSize, setPaperSize] = useState<PaperSize>("letter");
  const [udlStyle, setUdlStyle] = useState<PrintUdlStyle>("pictogramas");
  const [includeCutoutPage, setIncludeCutoutPage] = useState(true);

  const mission = useMemo(() => getMisionById(missionId), [missionId]);
  const area = useMemo(() => getAreaById(areaId), [areaId]);
  const nivelMeta = useMemo(
    () => NIVELES_EDUCATIVOS.find((n) => n.id === nivel) ?? NIVELES_EDUCATIVOS[1]!,
    [nivel]
  );

  const handleNivelChange = (nextNivel: NivelEducativo) => {
    setNivel(nextNivel);
    const nextAreas = getAreasForNivel(nextNivel);
    const firstArea = nextAreas[0]!;
    setAreaId(firstArea.id);
    const nextMissions = getMisionesFor(nextNivel, firstArea.id);
    if (nextMissions[0]) setMissionId(nextMissions[0].id);
    setUdlStyle(nextNivel === "NT1" || nextNivel === "NT2" ? "pictogramas" : "estandar");
  };

  const handleAreaChange = (nextArea: AreaCurricularId) => {
    setAreaId(nextArea);
    const nextMissions = getMisionesFor(nivel, nextArea);
    if (nextMissions[0]) setMissionId(nextMissions[0].id);
  };

  const mesaNumber = MESAS_AULA.indexOf(mesaId) + 1;

  return (
    <div className={`bitacora-app paper-${paperSize}`}>
      {/* Barra de configuración (oculta al imprimir / exportar PDF) */}
      <aside className="config-bar no-print">
        <div className="config-head">
          <div>
            <h1>Bitácora Tinku · Generador Imprimible</h1>
            <p>
              Hojas Carta chilena / A4 y fichas manipulativas con marcadores <strong>ArUco 4×4</strong>{" "}
              (<code>DICT_4X4_50</code>) · Sin campos PII.
            </p>
          </div>
          <button type="button" className="print-btn" onClick={() => window.print()}>
            🖨️ Imprimir / Guardar PDF
          </button>
        </div>

        <div className="config-grid">
          <label>
            <span>Nivel MINEDUC</span>
            <select
              value={nivel}
              onChange={(e) => handleNivelChange(e.target.value as NivelEducativo)}
            >
              {NIVELES_EDUCATIVOS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nombre} ({n.edadAproximada})
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>{nivel === "NT1" || nivel === "NT2" ? "Núcleo BCEP" : "Asignatura"}</span>
            <select
              value={areaId}
              onChange={(e) => handleAreaChange(e.target.value as AreaCurricularId)}
            >
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icono} {a.nombre}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Misión</span>
            <select value={missionId} onChange={(e) => setMissionId(e.target.value)}>
              {misiones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.titulo}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Mesa Anónima</span>
            <select value={mesaId} onChange={(e) => setMesaId(e.target.value as MesaId)}>
              {MESAS_AULA.map((m, idx) => (
                <option key={m} value={m}>
                  Mesa {idx + 1} ({m})
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Tamaño Hoja</span>
            <select value={paperSize} onChange={(e) => setPaperSize(e.target.value as PaperSize)}>
              <option value="letter">Carta (216 × 279 mm · Chile)</option>
              <option value="a4">A4 (210 × 297 mm)</option>
            </select>
          </label>

          <label>
            <span>Formato Accesible UDL</span>
            <select
              value={udlStyle}
              onChange={(e) => setUdlStyle(e.target.value as PrintUdlStyle)}
            >
              <option value="estandar">Estándar</option>
              <option value="pictogramas">Pictogramas (NT1–1.°B)</option>
              <option value="lectura_facil">Lectura Fácil (Pasos)</option>
            </select>
          </label>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={includeCutoutPage}
              onChange={(e) => setIncludeCutoutPage(e.target.checked)}
            />
            <span>Incluir Página 2 de Fichas Recortables ArUco</span>
          </label>
        </div>
      </aside>

      {/* PÁGINA 1: Hoja Híbrida de Trabajo de la Bitácora Tinku */}
      <main className="sheets-stack">
        <article className={`sheet sheet-${paperSize}`}>
          {/* Marcadores Fiduciales ArUco 4x4 en las 4 esquinas */}
          <div className="corner-marker tl" title="Fiducial ArUco #28">
            <div dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.tl, 54) }} />
            <span>ID {CORNER_MARKERS.tl}</span>
          </div>
          <div className="corner-marker tr" title="Fiducial ArUco #29">
            <div dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.tr, 54) }} />
            <span>ID {CORNER_MARKERS.tr}</span>
          </div>
          <div className="corner-marker bl" title="Fiducial ArUco #30">
            <div dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.bl, 54) }} />
            <span>ID {CORNER_MARKERS.bl}</span>
          </div>
          <div className="corner-marker br" title="Fiducial ArUco #31">
            <div dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.br, 54) }} />
            <span>ID {CORNER_MARKERS.br}</span>
          </div>

          <div className="sheet-inner">
            <header className="sheet-header">
              <div className="sheet-brand">
                <span className="sheet-logo">BITÁCORA TINKU</span>
                <span className="sheet-meta-tag">{nivelMeta.nombre}</span>
                <span className="sheet-meta-tag">
                  {area.icono} {area.nombre}
                </span>
              </div>
              <div className="sheet-anon-box">
                <div>
                  <strong>MESA {mesaNumber}</strong> (<code>{mesaId}</code>)
                </div>
                <div>Fecha: ____ / ____ / 202__</div>
              </div>
            </header>

            <section className="sheet-mission">
              <h2>{mission.titulo}</h2>
              <div className="sheet-oa">
                <strong>{mission.oaCodigo}:</strong> {mission.oaDescripcion}
              </div>

              {udlStyle === "lectura_facil" ? (
                <ol className="sheet-easy-steps">
                  {mission.consignaLecturaFacil.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : (
                <p className="sheet-prompt">{mission.consignaEstandar}</p>
              )}

              {udlStyle === "pictogramas" && (
                <div className="sheet-pictograms">
                  {mission.pictogramas.map((pic) => (
                    <div key={pic.etiqueta} className="sheet-pic-card">
                      <span className="sheet-pic-ico">{pic.icono}</span>
                      <span className="sheet-pic-txt">{pic.etiqueta}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Zona manuscrita / dibujo libre */}
            <section className="workspace-zone">
              <div className="zone-label">
                ✏️ Dibuja, calcula o escribe aquí la respuesta de tu mesa (sin pantallas):
              </div>
              <div className="drawing-canvas-box" />
            </section>

            {/* Zona de posicionamiento de ficha manipulativa ArUco */}
            <section className="token-drop-zone">
              <div className="drop-slot">
                <span>🎯 Coloca aquí la ficha física elegida por tu mesa para escanear con TinkuTab</span>
              </div>
              <div className="teacher-tip">
                <strong>Apoyo UDL:</strong> {mission.pistaUdl}
              </div>
            </section>

            <footer className="sheet-footer">
              <span>TinkuAula · Orquestación Físico-Digital Inversa · Privacidad Escolar (Cero PII)</span>
              <span>Hoja 1/2 · Formato {paperSize === "letter" ? "Carta" : "A4"}</span>
            </footer>
          </div>
        </article>

        {/* PÁGINA 2: Plancha Recortable de Fichas Manipulativas ArUco 4x4 */}
        {includeCutoutPage && (
          <article className={`sheet sheet-${paperSize} page-break`}>
            <div className="sheet-inner cutout-inner">
              <header className="sheet-header">
                <div className="sheet-brand">
                  <span className="sheet-logo">FICHAS TANGIBLES · ARUCO 4×4</span>
                  <span className="sheet-meta-tag">{mission.titulo}</span>
                </div>
                <div className="sheet-anon-box">
                  <strong>MESA {mesaNumber}</strong> · Recortar por línea punteada ✂️
                </div>
              </header>

              <p className="cutout-instructions">
                Recorta cada ficha por el borde punteado (se recomienda imprimir en cartulina de 180–240 g o
                termo-laminar en acabado mate para evitar reflejos al escanear con <strong>TinkuTab</strong>).
              </p>

              <div className="cutout-grid">
                {mission.fichas.map((ficha) => (
                  <div key={ficha.markerId} className="cutout-card">
                    <div className="cutout-top" style={{ borderBottomColor: ficha.colorHex }}>
                      <span className="cutout-icon">{ficha.icono}</span>
                      <div>
                        <div className="cutout-title">{ficha.etiqueta}</div>
                        <div className="cutout-sub">
                          {nivelMeta.etiquetaCorta} · ArUco 4×4 ID #{ficha.markerId}
                        </div>
                      </div>
                    </div>
                    <div
                      className="cutout-aruco"
                      dangerouslySetInnerHTML={{ __html: renderArucoSvg(ficha.markerId, 148) }}
                    />
                    <div className="cutout-foot">
                      <span>Mesa {mesaNumber}</span>
                      <span>DICT_4X4_50 · #{ficha.markerId}</span>
                    </div>
                  </div>
                ))}
              </div>

              <footer className="sheet-footer">
                <span>TinkuAula · Material Manipulativo Imprimible</span>
                <span>Hoja 2/2 · Marcadores ArUco 4×4 Verificados</span>
              </footer>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
