import { useMemo, useState } from "react";
import {
  getAreaById,
  getAreasForNivel,
  getMesaCornerMarkers,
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
type PrintBatchMode = "single" | "batch_6";

const ACTION_PICTOGRAMS: Record<
  ActionPictogramId,
  { id: ActionPictogramId; label: string; icon: string; subtitle: string }
> = {
  observar: { id: "observar", label: "Observar", icon: "👀", subtitle: "Mira con atención antes de responder" },
  dibujar: { id: "dibujar", label: "Dibujar", icon: "🖍️", subtitle: "Expresa tu idea con dibujos y colores" },
  escribir: { id: "escribir", label: "Escribir", icon: "✏️", subtitle: "Escribe con letra clara en la pauta" },
  contar: { id: "contar", label: "Contar", icon: "🔢", subtitle: "Cuenta, agrupa y registra cantidades" },
};

const QUICK_TEMPLATES: readonly {
  id: WorkLayout;
  title: string;
  band: string;
  nivelPreset: NivelEducativo;
  actionPreset: ActionPictogramId;
}[] = [
  {
    id: "lienzo",
    title: "Lienzo libre",
    band: "NT1 – NT2",
    nivelPreset: "NT2",
    actionPreset: "dibujar",
  },
  {
    id: "renglon_ancho",
    title: "Renglón imprenta punteado",
    band: "1.° – 2.° Básico",
    nivelPreset: "1B",
    actionPreset: "escribir",
  },
  {
    id: "mixta",
    title: "Pauta mixta (dibujo + escritura)",
    band: "3.° – 4.° Básico",
    nivelPreset: "3B",
    actionPreset: "observar",
  },
];

function defaultLayoutForNivel(nivel: NivelEducativo): WorkLayout {
  if (nivel === "NT1" || nivel === "NT2") return "lienzo";
  if (nivel === "1B" || nivel === "2B") return "renglon_ancho";
  return "mixta";
}

function ActionPictogramBadgeSvg({ actionId }: { actionId: ActionPictogramId }) {
  const meta = ACTION_PICTOGRAMS[actionId];
  return (
    <div className="sheet-action-pic">
      <svg viewBox="0 0 64 64" width="50" height="50" aria-hidden="true">
        <rect x="3" y="3" width="58" height="58" rx="14" fill="#FFFDF8" stroke="#1E293B" strokeWidth="2.8" />
        <text x="32" y="42" textAnchor="middle" fontSize="29">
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

interface PrintableSheetProps {
  mesaId: MesaId;
  paperSize: PaperSize;
  showMarginGuides: boolean;
  nivelLabel: string;
  areaIcon: string;
  areaName: string;
  missionTitle: string;
  oaCodigo: string;
  pistaUdl: string;
  actionPic: ActionPictogramId;
  customPrompt: string;
  workLayout: WorkLayout;
  pageNumber: number;
  totalPages: number;
  pageBreakBefore: boolean;
}

function PrintableMesaSheet({
  mesaId,
  paperSize,
  showMarginGuides,
  nivelLabel,
  areaIcon,
  areaName,
  missionTitle,
  oaCodigo,
  pistaUdl,
  actionPic,
  customPrompt,
  workLayout,
  pageNumber,
  totalPages,
  pageBreakBefore,
}: PrintableSheetProps) {
  const mesaMeta = MESA_DESIGN[mesaId];
  const corners = getMesaCornerMarkers(mesaId);

  return (
    <article
      className={`sheet sheet-${paperSize} ${showMarginGuides ? "show-guides" : ""} ${pageBreakBefore ? "page-break" : ""}`}
    >
      {/* Guías visuales de margen editorial (solo en pantalla, ocultas al imprimir) */}
      {showMarginGuides && <div className="screen-margin-guides no-print" aria-hidden="true" />}

      {/* 4 Marcadores ArUco 4x4 propios de la mesa con zona silenciosa blanca de 4mm */}
      <div className="corner-aruco tl" title={`ArUco #${corners.tl}`}>
        <div className="aruco-quiet-4mm" dangerouslySetInnerHTML={{ __html: renderArucoSvg(corners.tl, 50) }} />
        <span>ID {corners.tl}</span>
      </div>
      <div className="corner-aruco tr" title={`ArUco #${corners.tr}`}>
        <div className="aruco-quiet-4mm" dangerouslySetInnerHTML={{ __html: renderArucoSvg(corners.tr, 50) }} />
        <span>ID {corners.tr}</span>
      </div>
      <div className="corner-aruco bl" title={`ArUco #${corners.bl}`}>
        <div className="aruco-quiet-4mm" dangerouslySetInnerHTML={{ __html: renderArucoSvg(corners.bl, 50) }} />
        <span>ID {corners.bl}</span>
      </div>
      <div className="corner-aruco br" title={`ArUco #${corners.br}`}>
        <div className="aruco-quiet-4mm" dangerouslySetInnerHTML={{ __html: renderArucoSvg(corners.br, 50) }} />
        <span>ID {corners.br}</span>
      </div>

      <div className="sheet-inner">
        <header className="sheet-header">
          <div
            className="sheet-mesa-banner"
            style={{ borderColor: mesaMeta.colorHex, backgroundColor: mesaMeta.softBgHex }}
          >
            <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 34) }} />
            <div>
              <strong className="sheet-mesa-name">{mesaMeta.nombre}</strong>
              <span className="sheet-mesa-shape">{mesaMeta.shapeLabel}</span>
            </div>
          </div>

          <div className="sheet-title-meta">
            <div className="sheet-tags">
              <span className="sheet-pill">{nivelLabel}</span>
              <span className="sheet-pill">
                {areaIcon} {areaName}
              </span>
            </div>
            <h2>{missionTitle}</h2>
          </div>

          <div className="sheet-date-box">
            <div>Fecha: ____ / ____ / 202__</div>
            <small>{oaCodigo}</small>
          </div>
        </header>

        <section className="sheet-prompt-block">
          <ActionPictogramBadgeSvg actionId={actionPic} />
          <p className="sheet-andika-prompt">{customPrompt}</p>
        </section>

        <section className="sheet-work-area">
          {workLayout === "lienzo" && (
            <div className="work-lienzo">
              <span className="work-watermark">Espacio libre para dibujar, pintar o pegar ideas (NT1–NT2)</span>
            </div>
          )}

          {workLayout === "renglon_ancho" && (
            <div className="work-renglones" aria-label="Pauta de renglón imprenta ancho con línea punteada central">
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

        <section className="sheet-drop-row">
          <div className="aruco-slot-box">
            🎯 Apoya aquí la ficha ArUco 4×4 de {mesaMeta.nombre} para escanear con TinkuTab
          </div>
          <div className="udl-tip-box">
            <strong>Apoyo DUA:</strong> {pistaUdl}
          </div>
        </section>

        <footer className="sheet-footer">
          <span>
            Bitácora Tinku · {mesaMeta.nombre} ({mesaMeta.shapeLabel}) · Privacidad escolar (Cero PII)
          </span>
          <span>
            Hoja {pageNumber}/{totalPages} · {paperSize === "letter" ? "Carta" : "A4"}
          </span>
        </footer>
      </div>
    </article>
  );
}

export function App() {
  const initialConfig = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const salaParam = params.get("sala") ?? "AULA-2B";
    const nivelParam = params.get("nivel") as NivelEducativo | null;
    const resolvedNivel: NivelEducativo = NIVELES_EDUCATIVOS.some((n) => n.id === nivelParam)
      ? (nivelParam as NivelEducativo)
      : "2B";

    const validAreas = getAreasForNivel(resolvedNivel);
    const asigParam = params.get("asignatura") as AreaCurricularId | null;
    const resolvedArea: AreaCurricularId =
      asigParam && validAreas.some((a) => a.id === asigParam) ? asigParam : validAreas[0]!.id;

    const matchingMissions = getMisionesFor(resolvedNivel, resolvedArea);
    const fallbackMissions = getMisionesFor(resolvedNivel);
    const resolvedMission = matchingMissions[0] ?? fallbackMissions[0]!;

    return {
      sala: salaParam,
      nivel: resolvedNivel,
      areaId: resolvedArea,
      missionId: resolvedMission.id,
      prompt: resolvedMission.consignaEstandar,
      layout: defaultLayoutForNivel(resolvedNivel),
    };
  }, []);

  const [salaLabel] = useState<string>(initialConfig.sala);
  const [nivel, setNivel] = useState<NivelEducativo>(initialConfig.nivel);
  const areas = useMemo(() => getAreasForNivel(nivel), [nivel]);
  const [areaId, setAreaId] = useState<AreaCurricularId>(initialConfig.areaId);
  const misiones = useMemo(() => getMisionesFor(nivel, areaId), [nivel, areaId]);
  const [missionId, setMissionId] = useState<string>(initialConfig.missionId);

  const mission = useMemo(() => getMisionById(missionId), [missionId]);
  const area = useMemo(() => getAreaById(areaId), [areaId]);
  const nivelMeta = useMemo(
    () => NIVELES_EDUCATIVOS.find((n) => n.id === nivel) ?? NIVELES_EDUCATIVOS[1]!,
    [nivel]
  );

  const [batchMode, setBatchMode] = useState<PrintBatchMode>("single");
  const [mesaId, setMesaId] = useState<MesaId>("mesa_1");
  const [paperSize, setPaperSize] = useState<PaperSize>("letter");
  const [workLayout, setWorkLayout] = useState<WorkLayout>(initialConfig.layout);
  const [actionPic, setActionPic] = useState<ActionPictogramId>("dibujar");
  const [customPrompt, setCustomPrompt] = useState<string>(initialConfig.prompt);
  const [includeCutoutPage, setIncludeCutoutPage] = useState(true);
  const [showMarginGuides, setShowMarginGuides] = useState(true);
  const [udlView, setUdlView] = useState<UdlMode>("estandar");
  const [soundMuted, setSoundMuted] = useState(false);

  const mesasToRender: readonly MesaId[] = batchMode === "batch_6" ? MESAS_AULA : [mesaId];
  const totalPages = mesasToRender.length + (includeCutoutPage ? 1 : 0);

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

  const applyQuickTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setWorkLayout(tpl.id);
    setActionPic(tpl.actionPreset);
    handleNivelChange(tpl.nivelPreset);
    playTinkuSound("phase_change", soundMuted);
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

  return (
    <div className={`editorial-workbench paper-${paperSize}`} data-udl={udlView}>
      {/* Panel Editorial Izquierdo (Oculto al Imprimir) */}
      <aside className="editorial-sidebar no-print">
        <div className="sidebar-head">
          <div className="sidebar-eyebrow">TALLER EDITORIAL · SALA {salaLabel}</div>
          <h1>Bitácora Tinku</h1>
          <p>Diseña hojas tamaño Carta/A4 con zona silenciosa ArUco de 4 mm y lote de 6 mesas.</p>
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
          <button type="button" className="mini-pill" onClick={() => setSoundMuted((m) => !m)}>
            {soundMuted ? "🔇" : "🔔"}
          </button>
        </div>

        {/* Modo Individual vs Set Completo de 6 Mesas (Lote) */}
        <div className="control-section">
          <span className="section-label">1. Modo de Tiraje Editorial</span>
          <div className="batch-switch-row">
            <button
              type="button"
              className={batchMode === "single" ? "batch-btn active" : "batch-btn"}
              onClick={() => setBatchMode("single")}
            >
              📄 1 Ficha Individual
            </button>
            <button
              type="button"
              className={batchMode === "batch_6" ? "batch-btn active" : "batch-btn"}
              onClick={() => {
                setBatchMode("batch_6");
                playTinkuSound("phase_change", soundMuted);
              }}
            >
              📚 Set Completo (6 Mesas)
            </button>
          </div>

          {batchMode === "single" ? (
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
                    <span dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(m, 18) }} />
                    <span>{design.nombre}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="batch-summary-pill">
              ✅ Generando <strong>6 hojas correlativas (Mesa 1 a Mesa 6)</strong>, cada una con su
              figura geométrica y sus 4 marcadores ArUco 4×4 propios.
            </div>
          )}
        </div>

        {/* Plantillas Curriculares Rápidas por Tramo de Nivel */}
        <div className="control-section">
          <span className="section-label">2. Plantillas Rápidas por Nivel</span>
          <div className="layout-picks">
            {QUICK_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className={workLayout === tpl.id ? "layout-pick active" : "layout-pick"}
                onClick={() => applyQuickTemplate(tpl)}
              >
                <strong>{tpl.title}</strong>
                <small>{tpl.band}</small>
              </button>
            ))}
          </div>
        </div>

        {/* Currículum MINEDUC y Papel */}
        <div className="control-section">
          <span className="section-label">3. Currículum MINEDUC y Formato</span>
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
              aria-label="Tamaño hoja"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PaperSize)}
            >
              <option value="letter">Carta (216×279 mm)</option>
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
            aria-label="Misión"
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

        {/* Consigna Editable + Pictograma de Acción */}
        <div className="control-section">
          <span className="section-label">4. Consigna (Andika) y Pictograma</span>
          <textarea
            rows={3}
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            aria-label="Consigna editable"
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

        {/* Opciones de Mesa de Corte */}
        <div className="control-section">
          <label className="check-row">
            <input
              type="checkbox"
              checked={showMarginGuides}
              onChange={(e) => setShowMarginGuides(e.target.checked)}
            />
            <span>Mostrar guías de margen en pantalla</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={includeCutoutPage}
              onChange={(e) => setIncludeCutoutPage(e.target.checked)}
            />
            <span>Añadir plancha de Fichas Recortables ArUco</span>
          </label>
        </div>

        <button
          type="button"
          className="print-primary-btn"
          onClick={() => {
            playTinkuSound("aruco_scan", soundMuted);
            window.print();
          }}
        >
          🖨️ Imprimir {batchMode === "batch_6" ? `Set Completo (${totalPages} hojas)` : `PDF (${totalPages} hojas)`}
        </button>
      </aside>

      {/* Mesa de Corte Cálida (#EAE3D2) con Hojas a Escala Real */}
      <main className="cutting-mat-stage">
        <div className="mat-ruler-banner no-print">
          <span>
            Mesa de Corte Editorial · Formato{" "}
            <strong>{paperSize === "letter" ? "Carta 216 × 279 mm" : "A4 210 × 297 mm"}</strong>
          </span>
          <span>
            Zona silenciosa ArUco: <strong>4 mm</strong> · Total páginas: <strong>{totalPages}</strong>
          </span>
        </div>

        {mesasToRender.map((mId, index) => (
          <PrintableMesaSheet
            key={mId}
            mesaId={mId}
            paperSize={paperSize}
            showMarginGuides={showMarginGuides}
            nivelLabel={nivelMeta.nombre}
            areaIcon={area.icono}
            areaName={area.nombre}
            missionTitle={mission.titulo}
            oaCodigo={mission.oaCodigo}
            pistaUdl={mission.pistaUdl}
            actionPic={actionPic}
            customPrompt={customPrompt}
            workLayout={workLayout}
            pageNumber={index + 1}
            totalPages={totalPages}
            pageBreakBefore={index > 0}
          />
        ))}

        {/* Plancha de Fichas Recortables Manipulativas ArUco 4x4 */}
        {includeCutoutPage && (
          <article className={`sheet sheet-${paperSize} page-break`}>
            {showMarginGuides && <div className="screen-margin-guides no-print" aria-hidden="true" />}
            <div className="sheet-inner cutout-inner">
              <header className="sheet-header">
                <div className="sheet-title-meta">
                  <div className="sheet-tags">
                    <span className="sheet-pill">FICHAS TANGIBLES ARUCO 4×4</span>
                    <span className="sheet-pill">{nivelMeta.nombre}</span>
                  </div>
                  <h2>{mission.titulo}</h2>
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
                      className="aruco-quiet-4mm cutout-aruco"
                      dangerouslySetInnerHTML={{ __html: renderArucoSvg(ficha.markerId, 144) }}
                    />
                    <div className="cutout-foot">
                      <span>{batchMode === "batch_6" ? "Set Curso (Mesas 1–6)" : MESA_DESIGN[mesaId].nombre}</span>
                      <span>DICT_4X4_50 · #{ficha.markerId}</span>
                    </div>
                  </div>
                ))}
              </div>

              <footer className="sheet-footer">
                <span>Bitácora Tinku · Material Manipulativo Imprimible</span>
                <span>
                  Hoja {totalPages}/{totalPages} · Zona silenciosa 4 mm verificada
                </span>
              </footer>
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
