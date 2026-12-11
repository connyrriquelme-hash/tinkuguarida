import { useMemo, useState } from "react";
import {
  getAreaById,
  getAreasForNivel,
  getMisionById,
  getMisionesFor,
  MESAS_AULA,
  MESA_DESIGN,
  NIVELES_EDUCATIVOS,
  playTinkuSound,
  renderArucoSvg,
  renderMesaShapeSvg,
  type AreaCurricularId,
  type MesaId,
  type NivelEducativo,
  type UdlMode,
} from "@tinkuaula/shared-schemas";

type PaperSize = "letter" | "a4";
type WorkLayout = "lienzo" | "renglon_ancho" | "mixta";
type ActionPictogramId = "observar" | "dibujar" | "escribir" | "contar";

const ACTION_PICTOGRAMS: Record<
  ActionPictogramId,
  { id: ActionPictogramId; label: string; icon: string; subtitle: string }
> = {
  observar: {
    id: "observar",
    label: "Observar",
    icon: "👀",
    subtitle: "Mira con atención antes de responder",
  },
  dibujar: {
    id: "dibujar",
    label: "Dibujar",
    icon: "🖍️",
    subtitle: "Expresa tu idea con dibujos y colores",
  },
  escribir: {
    id: "escribir",
    label: "Escribir",
    icon: "✏️",
    subtitle: "Escribe con letra clara en la pauta",
  },
  contar: {
    id: "contar",
    label: "Contar",
    icon: "🔢",
    subtitle: "Cuenta, agrupa y registra cantidades",
  },
};

const WORK_LAYOUTS: Record<WorkLayout, { id: WorkLayout; label: string; nivelesHint: string }> = {
  lienzo: {
    id: "lienzo",
    label: "Lienzo libre",
    nivelesHint: "NT1 – NT2",
  },
  renglon_ancho: {
    id: "renglon_ancho",
    label: "Renglón imprenta ancho",
    nivelesHint: "1.° – 2.° Básico",
  },
  mixta: {
    id: "mixta",
    label: "Pauta mixta (dibujo + escritura)",
    nivelesHint: "3.° – 4.° Básico",
  },
};

const CORNER_MARKERS = {
  tl: 28,
  tr: 29,
  bl: 30,
  br: 31,
};

function defaultLayoutForNivel(nivel: NivelEducativo): WorkLayout {
  if (nivel === "NT1" || nivel === "NT2") return "lienzo";
  if (nivel === "1B" || nivel === "2B") return "renglon_ancho";
  return "mixta";
}

function ActionPictogramBadgeSvg({ actionId }: { actionId: ActionPictogramId }) {
  const meta = ACTION_PICTOGRAMS[actionId];
  return (
    <div className="sheet-action-pic">
      <svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true">
        <rect x="3" y="3" width="58" height="58" rx="14" fill="#FFFDF8" stroke="#1E293B" strokeWidth="2.8" />
        <text x="32" y="42" textAnchor="middle" fontSize="30">
          {meta.icon}
        </text>
      </svg>
      <div>
        <strong>{meta.label}</strong>
        <span>{meta.subtitle}</span>
      </div>
    </div>
  );
}

export function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);

  const [nivel, setNivel] = useState<NivelEducativo>(() => {
    const p = initialParams.get("nivel") as NivelEducativo | null;
    return NIVELES_EDUCATIVOS.some((n) => n.id === p) ? (p as NivelEducativo) : "2B";
  });

  const areas = useMemo(() => getAreasForNivel(nivel), [nivel]);
  const [areaId, setAreaId] = useState<AreaCurricularId>(() => {
    const p = initialParams.get("asignatura") as AreaCurricularId | null;
    const valid = getAreasForNivel(
      (initialParams.get("nivel") as NivelEducativo) || "2B"
    );
    if (p && valid.some((a) => a.id === p)) return p;
    return valid[0]!.id;
  });

  const misiones = useMemo(() => getMisionesFor(nivel, areaId), [nivel, areaId]);
  const [missionId, setMissionId] = useState<string>(() => {
    const list = getMisionesFor(
      (initialParams.get("nivel") as NivelEducativo) || "2B",
      (initialParams.get("asignatura") as AreaCurricularId) || undefined
    );
    return list[0]?.id ?? "basica-mat-valor-posicional";
  });

  const mission = useMemo(() => getMisionById(missionId), [missionId]);
  const area = useMemo(() => getAreaById(areaId), [areaId]);
  const nivelMeta = useMemo(
    () => NIVELES_EDUCATIVOS.find((n) => n.id === nivel) ?? NIVELES_EDUCATIVOS[1]!,
    [nivel]
  );

  const [mesaId, setMesaId] = useState<MesaId>("mesa_1");
  const [paperSize, setPaperSize] = useState<PaperSize>("letter");
  const [workLayout, setWorkLayout] = useState<WorkLayout>(() => defaultLayoutForNivel(nivel));
  const [actionPic, setActionPic] = useState<ActionPictogramId>("dibujar");
  const [customPrompt, setCustomPrompt] = useState<string>(() => mission.consignaEstandar);
  const [includeCutoutPage, setIncludeCutoutPage] = useState(true);
  const [udlView, setUdlView] = useState<UdlMode>("estandar");
  const [soundMuted, setSoundMuted] = useState(false);

  const mesaMeta = MESA_DESIGN[mesaId];

  const handleNivelChange = (nextNivel: NivelEducativo) => {
    setNivel(nextNivel);
    setWorkLayout(defaultLayoutForNivel(nextNivel));
    const nextAreas = getAreasForNivel(nextNivel);
    const firstArea = nextAreas[0]!;
    setAreaId(firstArea.id);
    const nextMissions = getMisionesFor(nextNivel, firstArea.id);
    if (nextMissions[0]) {
      setMissionId(nextMissions[0].id);
      setCustomPrompt(nextMissions[0].consignaEstandar);
    }
  };

  const handleAreaChange = (nextArea: AreaCurricularId) => {
    setAreaId(nextArea);
    const nextMissions = getMisionesFor(nivel, nextArea);
    if (nextMissions[0]) {
      setMissionId(nextMissions[0].id);
      setCustomPrompt(nextMissions[0].consignaEstandar);
    }
  };

  const handleMissionChange = (nextMissionId: string) => {
    setMissionId(nextMissionId);
    setCustomPrompt(getMisionById(nextMissionId).consignaEstandar);
  };

  const handlePrint = () => {
    playTinkuSound("aruco_scan", soundMuted);
    window.print();
  };

  return (
    <div className={`bitacora-shell paper-${paperSize}`} data-udl={udlView}>
      {/* Barra lateral personalizadora (oculta 100% al imprimir con @media print) */}
      <aside className="customizer-sidebar no-print">
        <div className="sidebar-head">
          <div className="sidebar-eyebrow">MATERIAL FÍSICO TANGIBLE · CERO PII</div>
          <h1>Bitácora Tinku</h1>
          <p>Personaliza tu hoja tamaño Carta/A4 con vista previa en vivo y marcadores ArUco 4×4.</p>
        </div>

        <div className="sidebar-tools-row">
          <button
            type="button"
            className={udlView === "estandar" ? "mini-pill active" : "mini-pill"}
            onClick={() => setUdlView("estandar")}
          >
            Estándar
          </button>
          <button
            type="button"
            className={udlView === "lectura_facil" ? "mini-pill active" : "mini-pill"}
            onClick={() => setUdlView("lectura_facil")}
          >
            Lectura Fácil
          </button>
          <button
            type="button"
            className={udlView === "alto_contraste" ? "mini-pill active" : "mini-pill"}
            onClick={() => setUdlView("alto_contraste")}
          >
            Alto Contraste
          </button>
          <button
            type="button"
            className="mini-pill"
            onClick={() => setSoundMuted((m) => !m)}
            title="Silenciar sonido"
          >
            {soundMuted ? "🔇" : "🔔"}
          </button>
        </div>

        {/* 1. Selector de Mesa 1 a 6 (Okabe-Ito + figura geométrica) */}
        <div className="control-section">
          <span className="section-label">1. Mesa (Número + Figura Geométrica)</span>
          <div className="mesa-selector-grid">
            {MESAS_AULA.map((m) => {
              const design = MESA_DESIGN[m];
              const active = mesaId === m;
              return (
                <button
                  key={m}
                  type="button"
                  className={active ? "mesa-pick active" : "mesa-pick"}
                  style={{
                    borderColor: active ? design.colorHex : undefined,
                    backgroundColor: active ? design.softBgHex : undefined,
                  }}
                  onClick={() => setMesaId(m)}
                >
                  <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(m, 20) }} />
                  <span>{design.nombre}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Currículum MINEDUC */}
        <div className="control-section">
          <span className="section-label">2. Currículum MINEDUC</span>
          <div className="two-col-selects">
            <select
              aria-label="Nivel MINEDUC"
              value={nivel}
              onChange={(e) => handleNivelChange(e.target.value as NivelEducativo)}
            >
              {NIVELES_EDUCATIVOS.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nombre}
                </option>
              ))}
            </select>
            <select
              aria-label="Tamaño de papel"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PaperSize)}
            >
              <option value="letter">Carta Chile (216×279 mm)</option>
              <option value="a4">A4 (210×297 mm)</option>
            </select>
          </div>

          <select
            aria-label="Asignatura o Núcleo"
            value={areaId}
            onChange={(e) => handleAreaChange(e.target.value as AreaCurricularId)}
          >
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.icono} {a.nombre}
              </option>
            ))}
          </select>

          <select
            aria-label="Misión pedagógica"
            value={missionId}
            onChange={(e) => handleMissionChange(e.target.value)}
          >
            {misiones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.titulo}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Consigna editable en Andika + Pictograma de acción */}
        <div className="control-section">
          <span className="section-label">3. Consigna Editable (Andika) y Pictograma</span>
          <textarea
            rows={3}
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            aria-label="Consigna editable de la hoja"
          />
          <div className="action-pic-grid">
            {(Object.keys(ACTION_PICTOGRAMS) as ActionPictogramId[]).map((id) => (
              <button
                key={id}
                type="button"
                className={actionPic === id ? "pic-pick active" : "pic-pick"}
                onClick={() => setActionPic(id)}
              >
                <span>{ACTION_PICTOGRAMS[id].icon}</span>
                <strong>{ACTION_PICTOGRAMS[id].label}</strong>
              </button>
            ))}
          </div>
        </div>

        {/* 4. Selector de Pauta de Trabajo */}
        <div className="control-section">
          <span className="section-label">4. Pauta de Trabajo Escolar</span>
          <div className="layout-picks">
            {(Object.keys(WORK_LAYOUTS) as WorkLayout[]).map((key) => (
              <button
                key={key}
                type="button"
                className={workLayout === key ? "layout-pick active" : "layout-pick"}
                onClick={() => setWorkLayout(key)}
              >
                <strong>{WORK_LAYOUTS[key].label}</strong>
                <small>{WORK_LAYOUTS[key].nivelesHint}</small>
              </button>
            ))}
          </div>

          <label className="cutout-toggle">
            <input
              type="checkbox"
              checked={includeCutoutPage}
              onChange={(e) => setIncludeCutoutPage(e.target.checked)}
            />
            <span>Incluir Hoja 2 con Fichas Recortables ArUco 4×4</span>
          </label>
        </div>

        <button type="button" className="print-primary-btn" onClick={handlePrint}>
          🖨️ Imprimir / Guardar PDF ({paperSize === "letter" ? "Carta" : "A4"})
        </button>
      </aside>

      {/* Vista Previa en Vivo Tamaño Carta / A4 */}
      <main className="preview-stage">
        {/* HOJA 1: Bitácora Híbrida de Mesa */}
        <article className={`sheet sheet-${paperSize}`}>
          {/* 4 Marcadores ArUco 4x4 con margen blanco protegido (quiet zone) */}
          <div className="corner-aruco tl" title="Fiducial ArUco #28">
            <div className="aruco-quiet-zone" dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.tl, 52) }} />
            <span>ID {CORNER_MARKERS.tl}</span>
          </div>
          <div className="corner-aruco tr" title="Fiducial ArUco #29">
            <div className="aruco-quiet-zone" dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.tr, 52) }} />
            <span>ID {CORNER_MARKERS.tr}</span>
          </div>
          <div className="corner-aruco bl" title="Fiducial ArUco #30">
            <div className="aruco-quiet-zone" dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.bl, 52) }} />
            <span>ID {CORNER_MARKERS.bl}</span>
          </div>
          <div className="corner-aruco br" title="Fiducial ArUco #31">
            <div className="aruco-quiet-zone" dangerouslySetInnerHTML={{ __html: renderArucoSvg(CORNER_MARKERS.br, 52) }} />
            <span>ID {CORNER_MARKERS.br}</span>
          </div>

          <div className="sheet-inner">
            {/* Encabezado con Mesa (Número + Figura Geométrica) — Cero PII */}
            <header className="sheet-header">
              <div className="sheet-mesa-banner" style={{ borderColor: mesaMeta.colorHex, backgroundColor: mesaMeta.softBgHex }}>
                <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 34) }} />
                <div>
                  <strong className="sheet-mesa-name">{mesaMeta.nombre}</strong>
                  <span className="sheet-mesa-shape">{mesaMeta.shapeLabel}</span>
                </div>
              </div>

              <div className="sheet-title-meta">
                <div className="sheet-tags">
                  <span className="sheet-pill">{nivelMeta.nombre}</span>
                  <span className="sheet-pill">
                    {area.icono} {area.nombre}
                  </span>
                </div>
                <h2>{mission.titulo}</h2>
              </div>

              <div className="sheet-date-box">
                <div>Fecha: ____ / ____ / 202__</div>
                <small>{mission.oaCodigo}</small>
              </div>
            </header>

            {/* Bloque de Consigna en Andika grande + Pictograma de Acción */}
            <section className="sheet-prompt-block">
              <ActionPictogramBadgeSvg actionId={actionPic} />
              <p className="sheet-andika-prompt">{customPrompt}</p>
            </section>

            {/* Pauta de Trabajo Dinámica según nivel */}
            <section className="sheet-work-area">
              {workLayout === "lienzo" && (
                <div className="work-lienzo">
                  <span className="work-watermark">Espacio libre para dibujar, pintar o pegar ideas (NT1–NT2)</span>
                </div>
              )}

              {workLayout === "renglon_ancho" && (
                <div className="work-renglones" aria-label="Pauta de renglón imprenta ancho con línea central punteada">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="wide-ruled-row">
                      <div className="rule-top" />
                      <div className="rule-mid-dashed" />
                      <div className="rule-base" />
                    </div>
                  ))}
                </div>
              )}

              {workLayout === "mixta" && (
                <div className="work-mixta">
                  <div className="mixta-draw-box">
                    <span className="work-watermark">Esquema, dibujo o representación visual</span>
                  </div>
                  <div className="mixta-lines">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="standard-line-row" />
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Zona de Ficha Física ArUco + Pie limpio */}
            <section className="sheet-drop-row">
              <div className="aruco-slot-box">
                🎯 Apoya aquí la ficha ArUco 4×4 elegida por tu mesa para escanear con TinkuTab
              </div>
              <div className="udl-tip-box">
                <strong>Apoyo DUA:</strong> {mission.pistaUdl}
              </div>
            </section>

            <footer className="sheet-footer">
              <span>Bitácora Tinku · TinkuAula (Privacidad escolar: cero nombres ni RUT)</span>
              <span>Hoja 1/{includeCutoutPage ? 2 : 1} · {paperSize === "letter" ? "Carta" : "A4"}</span>
            </footer>
          </div>
        </article>

        {/* HOJA 2: Fichas Recortables Manipulativas ArUco 4x4 */}
        {includeCutoutPage && (
          <article className={`sheet sheet-${paperSize} page-break`}>
            <div className="sheet-inner cutout-inner">
              <header className="sheet-header">
                <div className="sheet-mesa-banner" style={{ borderColor: mesaMeta.colorHex, backgroundColor: mesaMeta.softBgHex }}>
                  <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 30) }} />
                  <div>
                    <strong className="sheet-mesa-name">{mesaMeta.nombre}</strong>
                    <span className="sheet-mesa-shape">Fichas ArUco 4×4</span>
                  </div>
                </div>
                <div className="sheet-title-meta">
                  <h2>Fichas Recortables · {mission.titulo}</h2>
                  <small>Recortar por línea punteada ✂️ · Imprimir en cartulina mate (180–240 g)</small>
                </div>
              </header>

              <div className="cutout-grid">
                {mission.fichas.map((ficha) => (
                  <div key={ficha.markerId} className="cutout-card">
                    <div className="cutout-head" style={{ borderBottomColor: ficha.colorHex }}>
                      <span className="cutout-ico">{ficha.icono}</span>
                      <div>
                        <strong>{ficha.etiqueta}</strong>
                        <small>
                          {nivelMeta.etiquetaCorta} · ArUco #{ficha.markerId}
                        </small>
                      </div>
                    </div>
                    <div
                      className="cutout-aruco-protected"
                      dangerouslySetInnerHTML={{ __html: renderArucoSvg(ficha.markerId, 146) }}
                    />
                    <div className="cutout-foot">
                      <span>{mesaMeta.nombre}</span>
                      <span>DICT_4X4_50 · #{ficha.markerId}</span>
                    </div>
                  </div>
                ))}
              </div>

              <footer className="sheet-footer">
                <span>Bitácora Tinku · Material Manipulativo Imprimible</span>
                <span>Hoja 2/2 · Margen blanco ArUco protegido</span>
              </footer>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
