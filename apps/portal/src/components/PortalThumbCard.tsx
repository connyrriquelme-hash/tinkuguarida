import { useEffect, useRef, useState } from "react";
import { renderArucoSvg } from "@tinkuaula/shared-schemas";

export type PortalAppId = "proyector" | "tinkutab" | "observatorio" | "bitacora";
export type PreviewMode = "live" | "schematic";

export interface PortalAppDescriptor {
  id: PortalAppId;
  title: string;
  subtitle: string;
  badge: string;
  baseUrl: string;
  pagesFallbackUrl: string;
  accentHex: string;
  highlights: readonly string[];
  supportsPreviewParam: boolean;
}

interface PortalThumbCardProps {
  app: PortalAppDescriptor;
  resolvedBaseUrl: string;
  usingFallback: boolean;
  salaCode: string;
  mode: PreviewMode;
  onToggleMode: () => void;
}

function InteractiveSchematic({ appId, salaCode }: { appId: PortalAppId; salaCode: string }) {
  if (appId === "proyector") {
    return (
      <div className="schematic sch-proyector">
        <div className="sch-top">
          <span className="sch-pill accent-sky">Proyector 3D · {salaCode}</span>
          <div className="sch-mini-pills">
            <span>✨ Estándar</span>
            <span className="on">🖼️ Pictogramas</span>
            <span>◐ Contraste</span>
            <span>📖 Fácil</span>
          </div>
        </div>
        <div className="sch-proyector-stage">
          <div className="sch-biome-orb">🏔️ 🌲 💧 ☀️</div>
          <div className="sch-prompt-mini">
            <strong>Escenario 3D Colectivo (Three.js)</strong>
            <span>6 biomas curriculares MINEDUC NT1–4.°B + voz es-CL</span>
          </div>
        </div>
        <div className="sch-tables-row">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} className={n <= 4 ? "sch-table active" : "sch-table"}>
              Mesa {n}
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
          <span className="sch-pill accent-amber">TinkuTab PWA · 1280×720</span>
          <span className="sch-pill">☀️ WakeLock · 🎙️ PTT es-CL</span>
        </div>
        <div className="sch-tab-cols">
          <div className="sch-col">
            <div className="sch-col-title">Currículum MINEDUC</div>
            <div className="sch-chips">
              <span>NT1</span>
              <span className="on">NT2</span>
              <span>1.°B</span>
              <span>4.°B</span>
            </div>
            <div className="sch-bar" />
            <div className="sch-bar short" />
          </div>
          <div className="sch-col sch-camera">
            <div className="sch-reticle">
              <span>📷 ArUco 4×4</span>
            </div>
          </div>
          <div className="sch-col">
            <div className="sch-col-title">Batuta Docente</div>
            <div className="sch-ptt">🎙️ Push-to-Talk</div>
            <div className="sch-mini-tokens">
              <span>💧 #0</span>
              <span>☀️ #1</span>
              <span>🌲 #2</span>
              <span>🦌 #5</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (appId === "observatorio") {
    return (
      <div className="schematic sch-observatorio">
        <div className="sch-top">
          <span className="sch-pill accent-emerald">Observatorio UTP · Cero PII</span>
          <span className="sch-pill">📥 Exportar CSV</span>
        </div>
        <div className="sch-kpi-row">
          <div className="sch-kpi">
            <strong>94%</strong>
            <span>Equidad mesas</span>
          </div>
          <div className="sch-kpi">
            <strong>112 ms</strong>
            <span>Latencia Edge</span>
          </div>
          <div className="sch-kpi">
            <strong>18 / 18</strong>
            <span>Áreas MINEDUC</span>
          </div>
        </div>
        <div className="sch-bars-group">
          <div className="sch-chart-bar">
            <span>Pictogramas</span>
            <div>
              <i style={{ width: "78%", background: "#10b981" }} />
            </div>
          </div>
          <div className="sch-chart-bar">
            <span>Estándar</span>
            <div>
              <i style={{ width: "56%", background: "#3b82f6" }} />
            </div>
          </div>
          <div className="sch-chart-bar">
            <span>Alto Contraste</span>
            <div>
              <i style={{ width: "32%", background: "#eab308" }} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="schematic sch-bitacora">
      <div className="sch-paper">
        <div className="sch-paper-corners">
          <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(28, 28) }} />
          <strong>BITÁCORA TINKU · CARTA / A4</strong>
          <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(29, 28) }} />
        </div>
        <div className="sch-paper-body">
          <div className="sch-paper-draw">✏️ Zona de dibujo y escritura manuscrita</div>
          <div className="sch-paper-tokens">
            <div className="sch-cutout">
              <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(0, 34) }} />
              <small>💧 ID #0</small>
            </div>
            <div className="sch-cutout">
              <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(2, 34) }} />
              <small>🌲 ID #2</small>
            </div>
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
  salaCode,
  mode,
  onToggleMode,
}: PortalThumbCardProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.42);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const launchUrl = `${resolvedBaseUrl}?sala=${encodeURIComponent(salaCode)}`;
  const previewUrl = app.supportsPreviewParam
    ? `${resolvedBaseUrl}?sala=${encodeURIComponent(salaCode)}&preview=1`
    : launchUrl;

  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(width / 1280);
      }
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
    <article className="portal-card" style={{ borderTopColor: app.accentHex }}>
      <div className="card-head">
        <div>
          <div className="card-badge-row">
            <span className="card-badge" style={{ color: app.accentHex }}>
              {app.badge}
            </span>
            {usingFallback && (
              <span className="fallback-pill" title="Subdominio personalizado aún propagando DNS; usando respaldo activo de Cloudflare Pages">
                Respaldo Pages
              </span>
            )}
          </div>
          <h2>{app.title}</h2>
          <p className="card-subtitle">{app.subtitle}</p>
        </div>

        <button
          type="button"
          className="mode-chip-btn"
          onClick={onToggleMode}
          title="Alternar entre miniatura iframe en vivo y esquema liviano para equipos escolares"
        >
          {mode === "live" ? "⚡ Cambiar a Esquema" : "🖥️ Ver Miniatura en vivo"}
        </button>
      </div>

      {/* Contenedor aspect-video con iframe escalado (1280x720) o esquema interactivo */}
      <div ref={frameRef} className="thumb-viewport">
        {mode === "live" ? (
          <>
            {!iframeLoaded && (
              <div className="iframe-loading">
                <span>Cargando miniatura en vivo de {app.title}...</span>
              </div>
            )}
            <iframe
              title={`Miniatura en vivo de ${app.title}`}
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

        <a
          href={launchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="launch-btn"
          style={{ backgroundColor: app.accentHex }}
        >
          Abrir en sala {salaCode} ↗
        </a>
      </div>
    </article>
  );
}
