import { useEffect, useRef, useState } from "react";
import {
  MESAS_AULA,
  MESA_DESIGN,
  renderArucoSvg,
  renderMesaShapeSvg,
} from "@tinkuaula/shared-schemas";

export type PortalAppId = "proyector" | "tinkutab" | "observatorio" | "bitacora";
export type PreviewMode = "live" | "schematic";

export interface PortalAppDescriptor {
  id: PortalAppId;
  title: string;
  roleLabel: string;
  subtitle: string;
  baseUrl: string;
  pagesFallbackUrl: string;
  accentVar: string;
  accentHex: string;
  highlights: readonly string[];
  supportsPreviewParam: boolean;
}

interface PortalThumbCardProps {
  app: PortalAppDescriptor;
  resolvedBaseUrl: string;
  usingFallback: boolean;
  queryParams: string;
  salaCode: string;
  mode: PreviewMode;
  onToggleMode: () => void;
  onCopyLink: (url: string, title: string) => void;
}

function InteractiveSchematic({ appId, salaCode }: { appId: PortalAppId; salaCode: string }) {
  if (appId === "proyector") {
    return (
      <div className="schematic sch-proyector">
        <div className="sch-top">
          <span className="sch-pill brand">Proyector 3D · {salaCode}</span>
          <div className="sch-mini-pills">
            <span className="on">1. Inicio</span>
            <span>2. Exploración</span>
            <span>3. Cierre</span>
          </div>
        </div>
        <div className="sch-proyector-stage">
          <div className="sch-biome-orb">🏔️ 🌲 💧 ☀️</div>
          <div className="sch-prompt-mini">
            <strong>Consigna en Andika legible a 5 metros</strong>
            <span>6 biomas Three.js · Spotlight vivo · Voz es-CL</span>
          </div>
        </div>
        <div className="sch-tables-row">
          {MESAS_AULA.map((mesaId) => (
            <span
              key={mesaId}
              className="sch-table"
              style={{ borderColor: MESA_DESIGN[mesaId].colorHex }}
            >
              <i dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(mesaId, 14) }} />
              M{MESA_DESIGN[mesaId].numero}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (appId === "tinkutab") {
    return (
      <div className="schematic sch-tinkutab">
        <div className="sch-top">
          <span className="sch-pill river">TinkuTab · Batuta Docente</span>
          <span className="sch-pill">🔔 Campana · 🔄 Turno</span>
        </div>
        <div className="sch-tab-body">
          <div className="sch-reticle">
            <span>📷 Escáner ArUco 4×4</span>
          </div>
          <div className="sch-thumb-dock">
            <span className="sch-side-btn">📷</span>
            <span className="sch-ptt-circle">🎙️ Voz</span>
            <span className="sch-side-btn">🔊</span>
          </div>
        </div>
      </div>
    );
  }

  if (appId === "observatorio") {
    return (
      <div className="schematic sch-observatorio">
        <div className="sch-top">
          <span className="sch-pill forest">Observatorio UTP · Cero PII</span>
          <span className="sch-pill">📥 CSV</span>
        </div>
        <div className="sch-gauge-row">
          <div className="sch-mini-gauge">
            <strong>92%</strong>
            <small>Equidad</small>
          </div>
          <div className="sch-bars-group">
            {MESAS_AULA.slice(0, 4).map((m, idx) => (
              <div key={m} className="sch-chart-bar">
                <i dangerouslySetInnerHTML={{ __html: renderMesaShapeSvg(m, 12) }} />
                <div>
                  <span
                    style={{
                      width: `${82 - idx * 14}%`,
                      background: MESA_DESIGN[m].colorHex,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="schematic sch-bitacora">
      <div className="sch-paper">
        <div className="sch-paper-corners">
          <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(28, 24) }} />
          <strong>BITÁCORA TINKU · CARTA</strong>
          <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(29, 24) }} />
        </div>
        <div className="sch-paper-body">
          <div className="sch-paper-lines">
            <span />
            <span className="dashed" />
            <span />
          </div>
          <div className="sch-paper-token">
            <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(2, 34) }} />
            <small>ArUco #2</small>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalThumbCard({
  app,
  resolvedBaseUrl,
  usingFallback,
  queryParams,
  salaCode,
  mode,
  onToggleMode,
  onCopyLink,
}: PortalThumbCardProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.42);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const launchUrl = `${resolvedBaseUrl}?${queryParams}`;
  const previewUrl = app.supportsPreviewParam ? `${launchUrl}&preview=1` : launchUrl;

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) setScale(width / 1280);
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setIframeLoaded(false);
  }, [previewUrl, mode]);

  return (
    <article className="portal-card">
      <div className="card-semantic-band" style={{ backgroundColor: app.accentHex }} />

      <div className="card-body">
        <div className="card-head">
          <div>
            <div className="card-role-row">
              <span
                className="role-pill"
                style={{
                  backgroundColor: `${app.accentHex}1A`,
                  color: app.accentHex,
                  borderColor: `${app.accentHex}55`,
                }}
              >
                {app.roleLabel}
              </span>
              {usingFallback && (
                <span className="fallback-pill" title="Usando respaldo activo de Cloudflare Pages">
                  Respaldo Pages
                </span>
              )}
            </div>
            <h2>{app.title}</h2>
            <p className="card-subtitle">{app.subtitle}</p>
          </div>

          <button
            type="button"
            className="mode-toggle-btn"
            onClick={onToggleMode}
            title="Alternar entre vista previa en vivo y esquema interactivo"
          >
            {mode === "live" ? "⚡ Esquema interactivo" : "🖥️ Vista previa en vivo"}
          </button>
        </div>

        <div ref={frameRef} className="thumb-viewport">
          {mode === "live" ? (
            <>
              {!iframeLoaded && (
                <div className="iframe-loading">
                  <span>Cargando vista previa en vivo de {app.title}...</span>
                </div>
              )}
              <iframe
                title={`Vista previa en vivo de ${app.title}`}
                src={previewUrl}
                sandbox="allow-scripts allow-same-origin"
                loading="lazy"
                className="scaled-iframe"
                onLoad={() => setIframeLoaded(true)}
                style={{
                  transform: `scale(${scale})`,
                  transformOrigin: "top left",
                }}
              />
              <a
                href={launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="thumb-click-veil"
                aria-label={`Abrir ${app.title} en la sala ${salaCode}`}
              >
                <span className="veil-pill">↗ Abrir {app.title}</span>
              </a>
            </>
          ) : (
            <InteractiveSchematic appId={app.id} salaCode={salaCode} />
          )}
        </div>

        <div className="card-footer">
          <div className="card-tags">
            {app.highlights.map((item) => (
              <span key={item} className="tag">
                {item}
              </span>
            ))}
          </div>

          <div className="card-actions">
            <button
              type="button"
              className="copy-link-btn"
              onClick={() => onCopyLink(launchUrl, app.title)}
              title={`Copiar enlace directo de ${app.title}`}
            >
              📋 Copiar enlace
            </button>
            <a
              href={launchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="launch-btn"
              style={{ backgroundColor: app.accentHex }}
            >
              Ingresar ↗
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
