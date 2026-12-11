import { useEffect, useRef, useState } from "react";
import { MESA_DESIGN, renderArucoSvg } from "@tinkuaula/shared-schemas";

export type PortalAppId = "proyector" | "tinkutab" | "observatorio" | "bitacora";
export type PreviewMode = "illustration" | "live";

export interface PortalAppDescriptor {
  id: PortalAppId;
  title: string;
  roleLabel: string;
  subtitle: string;
  baseUrl: string;
  pagesFallbackUrl: string;
  accentHex: string;
  cycleStep: 1 | 2 | 3;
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
  highlighted: boolean;
  onToggleMode: () => void;
  onCopyLink: (url: string, title: string) => void;
}

function OriginalAppIllustration({ appId, salaCode }: { appId: PortalAppId; salaCode: string }) {
  if (appId === "proyector") {
    // Escena de proyector con flora nativa chilena (araucarias, cordillera y 6 pedestales)
    return (
      <div className="illustration-wrap">
        <svg viewBox="0 0 480 270" className="orig-svg" role="img" aria-label="Ilustración Proyector 3D con flora nativa chilena">
          <defs>
            <linearGradient id="skyWarm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#CBE8F6" />
              <stop offset="65%" stopColor="#FFF7E6" />
              <stop offset="100%" stopColor="#F6EFE2" />
            </linearGradient>
          </defs>
          <rect width="480" height="270" fill="url(#skyWarm)" />
          {/* Sol andino cálido */}
          <circle cx="395" cy="64" r="30" fill="#FDE68A" />
          <circle cx="395" cy="64" r="20" fill="#E69F00" />
          {/* Cordillera de los Andes */}
          <path d="M0 185 L85 95 L155 155 L245 78 L335 150 L410 104 L480 185 Z" fill="#CBD5E1" />
          <path d="M85 95 L110 120 L65 120 Z M245 78 L272 108 L220 108 Z M410 104 L430 126 L390 126 Z" fill="#FFFFFF" />
          {/* Pradera y río */}
          <path d="M0 178 Q120 155 240 175 T480 168 L480 270 L0 270 Z" fill="#CFE9DB" />
          <path d="M210 175 Q245 215 190 270 L280 270 Q285 215 255 175 Z" fill="#56B4E9" opacity="0.72" />
          {/* Araucarias nativas estilizadas */}
          <g fill="#2A7B5C" stroke="#1E293B" strokeWidth="2">
            <rect x="78" y="138" width="8" height="46" fill="#8B5A2B" />
            <ellipse cx="82" cy="136" rx="28" ry="10" />
            <ellipse cx="82" cy="123" rx="21" ry="8" />
            <rect x="370" y="134" width="9" height="52" fill="#8B5A2B" />
            <ellipse cx="374" cy="132" rx="32" ry="11" />
            <ellipse cx="374" cy="118" rx="23" ry="9" />
          </g>
          {/* Cartelera infantil flotante */}
          <rect x="112" y="22" width="256" height="44" rx="14" fill="#FFFDF8" stroke="#D95D39" strokeWidth="3" />
          <text x="240" y="42" textAnchor="middle" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="13" fill="#1E293B">
            Proyector 3D · Sala {salaCode}
          </text>
          <text x="240" y="57" textAnchor="middle" fontFamily="Andika, sans-serif" fontSize="11" fill="#475569">
            1. Inicio · 2. Exploración · 3. Cierre
          </text>
          {/* Hemiciclo de 6 pedestales Okabe-Ito */}
          <g>
            <circle cx="95" cy="232" r="14" fill={MESA_DESIGN.mesa_1.colorHex} stroke="#1E293B" strokeWidth="2.2" />
            <polygon points="152,222 165,246 139,246" fill={MESA_DESIGN.mesa_2.colorHex} stroke="#1E293B" strokeWidth="2.2" />
            <rect x="196" y="228" width="24" height="24" rx="4" fill={MESA_DESIGN.mesa_3.colorHex} stroke="#1E293B" strokeWidth="2.2" />
            <polygon points="272,226 286,240 272,254 258,240" fill={MESA_DESIGN.mesa_4.colorHex} stroke="#1E293B" strokeWidth="2.2" />
            <polygon points="328,223 340,230 340,244 328,251 316,244 316,230" fill={MESA_DESIGN.mesa_5.colorHex} stroke="#1E293B" strokeWidth="2.2" />
            <polygon points="386,220 390,230 400,231 392,238 394,248 386,242 378,248 380,238 372,231 382,230" fill={MESA_DESIGN.mesa_6.colorHex} stroke="#1E293B" strokeWidth="2" />
          </g>
        </svg>
      </div>
    );
  }

  if (appId === "tinkutab") {
    // Mano sosteniendo batuta móvil con ondas de voz + marco escáner ArUco
    return (
      <div className="illustration-wrap">
        <svg viewBox="0 0 480 270" className="orig-svg" role="img" aria-label="Ilustración mano docente con TinkuTab móvil">
          <rect width="480" height="270" fill="#FBF4E9" />
          {/* Ondas sonoras de voz docente */}
          <g fill="none" stroke="#D95D39" strokeWidth="3" strokeLinecap="round" opacity="0.55">
            <path d="M124 95 Q102 135 124 175" />
            <path d="M102 75 Q70 135 102 195" opacity="0.55" />
            <path d="M356 95 Q378 135 356 175" />
            <path d="M378 75 Q410 135 378 195" opacity="0.55" />
          </g>
          {/* Silueta estilizada de mano sosteniendo el teléfono */}
          <path d="M168 270 L168 182 Q168 158 188 156 L292 156 Q314 158 314 182 L314 270 Z" fill="#E8C29E" stroke="#1E293B" strokeWidth="2.5" />
          {/* Cuerpo del celular TinkuTab */}
          <rect x="174" y="24" width="132" height="224" rx="22" fill="#1E293B" />
          <rect x="182" y="34" width="116" height="204" rx="15" fill="#FFFDF8" />
          {/* Visor ArUco con esquinas verde bosque */}
          <rect x="194" y="48" width="92" height="72" rx="10" fill="#EBF7F0" stroke="#E5DEC9" strokeWidth="2" />
          <path d="M202 64 V56 H210 M270 56 H278 V64 M202 104 V112 H210 M270 112 H278 V104" fill="none" stroke="#2A7B5C" strokeWidth="4" strokeLinecap="round" />
          <rect x="226" y="70" width="28" height="28" rx="4" fill="#1E293B" />
          <rect x="231" y="75" width="7" height="7" fill="#FFFFFF" />
          <rect x="242" y="86" width="7" height="7" fill="#FFFFFF" />
          {/* Chips de campana y turno */}
          <rect x="194" y="130" width="43" height="24" rx="8" fill="#FFF7E6" stroke="#C97A16" strokeWidth="1.8" />
          <text x="215" y="146" textAnchor="middle" fontSize="12">🔔</text>
          <rect x="243" y="130" width="43" height="24" rx="8" fill="#E8F4FA" stroke="#1D6FA5" strokeWidth="1.8" />
          <text x="264" y="146" textAnchor="middle" fontSize="12">🔄</text>
          {/* Botón gigante central 84px de voz con anillo reactivo */}
          <circle cx="240" cy="196" r="30" fill="#D95D39" opacity="0.2" />
          <circle cx="240" cy="196" r="22" fill="#D95D39" stroke="#FFFFFF" strokeWidth="3" />
          <text x="240" y="202" textAnchor="middle" fontSize="17" fill="#FFFFFF">🎙️</text>
          {/* Etiqueta lateral */}
          <rect x="336" y="34" width="122" height="44" rx="12" fill="#FFFFFF" stroke="#E5DEC9" strokeWidth="2" />
          <text x="397" y="53" textAnchor="middle" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="11" fill="#D95D39">
            Thumb-Zone 100dvh
          </text>
          <text x="397" y="68" textAnchor="middle" fontFamily="Andika, sans-serif" fontSize="10" fill="#475569">
            Voz + ArUco + Háptica
          </text>
        </svg>
      </div>
    );
  }

  if (appId === "observatorio") {
    // Balanza de equidad UTP con figuras geométricas Okabe-Ito y arco de equidad
    return (
      <div className="illustration-wrap">
        <svg viewBox="0 0 480 270" className="orig-svg" role="img" aria-label="Ilustración balanza de equidad pedagógica UTP">
          <rect width="480" height="270" fill="#F2F8F4" />
          {/* Arco semicircular de equidad de fondo */}
          <path d="M128 190 A112 112 0 0 1 352 190" fill="none" stroke="#E5DEC9" strokeWidth="14" strokeLinecap="round" />
          <path d="M128 190 A112 112 0 0 1 334 128" fill="none" stroke="#2A7B5C" strokeWidth="14" strokeLinecap="round" />
          {/* Pilar y brazo de balanza equilibrada */}
          <rect x="234" y="102" width="12" height="122" rx="6" fill="#475569" />
          <rect x="186" y="220" width="108" height="16" rx="8" fill="#1E293B" />
          <line x1="126" y1="112" x2="354" y2="112" stroke="#1E293B" strokeWidth="7" strokeLinecap="round" />
          <circle cx="240" cy="112" r="11" fill="#2A7B5C" stroke="#FFFFFF" strokeWidth="3" />
          {/* Platillo izquierdo: Mesas 1, 2, 3 */}
          <line x1="146" y1="112" x2="122" y2="168" stroke="#64748B" strokeWidth="2.5" />
          <line x1="146" y1="112" x2="170" y2="168" stroke="#64748B" strokeWidth="2.5" />
          <path d="M104 168 Q146 186 188 168 Z" fill="#FFFDF8" stroke="#1E293B" strokeWidth="2.5" />
          <circle cx="128" cy="156" r="10" fill={MESA_DESIGN.mesa_1.colorHex} stroke="#1E293B" strokeWidth="2" />
          <polygon points="148,144 159,165 137,165" fill={MESA_DESIGN.mesa_2.colorHex} stroke="#1E293B" strokeWidth="2" />
          <rect x="160" y="148" width="16" height="16" rx="3" fill={MESA_DESIGN.mesa_3.colorHex} stroke="#1E293B" strokeWidth="2" />
          {/* Platillo derecho: Mesas 4, 5, 6 */}
          <line x1="334" y1="112" x2="310" y2="168" stroke="#64748B" strokeWidth="2.5" />
          <line x1="334" y1="112" x2="358" y2="168" stroke="#64748B" strokeWidth="2.5" />
          <path d="M292 168 Q334 186 376 168 Z" fill="#FFFDF8" stroke="#1E293B" strokeWidth="2.5" />
          <polygon points="314,146 324,156 314,166 304,156" fill={MESA_DESIGN.mesa_4.colorHex} stroke="#1E293B" strokeWidth="2" />
          <polygon points="336,146 345,151 345,161 336,166 327,161 327,151" fill={MESA_DESIGN.mesa_5.colorHex} stroke="#1E293B" strokeWidth="2" />
          <circle cx="356" cy="156" r="9" fill={MESA_DESIGN.mesa_6.colorHex} stroke="#1E293B" strokeWidth="2" />
          {/* Tarjeta superior de síntesis */}
          <rect x="150" y="20" width="180" height="44" rx="12" fill="#FFFFFF" stroke="#2A7B5C" strokeWidth="2.5" />
          <text x="240" y="39" textAnchor="middle" fontFamily="Atkinson Hyperlegible, sans-serif" fontWeight="700" fontSize="14" fill="#2A7B5C">
            92% Equidad · Cero PII
          </text>
          <text x="240" y="55" textAnchor="middle" fontFamily="Andika, sans-serif" fontSize="10.5" fill="#475569">
            Acta UTP + CSV Anonimizado
          </text>
        </svg>
      </div>
    );
  }

  // Hoja editorial sobre mesa de corte con 4 esquinas ArUco reales + lápiz escolar
  return (
    <div className="illustration-wrap bitacora-art">
      <div className="art-cutting-mat">
        <div className="art-letter-sheet">
          <div className="art-corner tl" dangerouslySetInnerHTML={{ __html: renderArucoSvg(28, 22) }} />
          <div className="art-corner tr" dangerouslySetInnerHTML={{ __html: renderArucoSvg(29, 22) }} />
          <div className="art-corner bl" dangerouslySetInnerHTML={{ __html: renderArucoSvg(30, 22) }} />
          <div className="art-corner br" dangerouslySetInnerHTML={{ __html: renderArucoSvg(31, 22) }} />
          <div className="art-sheet-content">
            <div className="art-sheet-head">
              <span className="art-mesa-dot" style={{ background: MESA_DESIGN.mesa_1.colorHex }} />
              <strong>Bitácora Tinku · Set 6 Mesas</strong>
            </div>
            <div className="art-ruled-lines">
              <span />
              <span className="mid" />
              <span />
              <span className="mid" />
            </div>
            <div className="art-bottom-row">
              <div className="art-token-box">
                <span dangerouslySetInnerHTML={{ __html: renderArucoSvg(2, 26) }} />
                <small>ArUco 4×4</small>
              </div>
              <span className="art-pencil">✏️</span>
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
  queryParams,
  salaCode,
  mode,
  highlighted,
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
      if (el.clientWidth > 0) setScale(el.clientWidth / 1280);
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
    <article
      className={`portal-card ${highlighted ? "cycle-highlighted" : ""}`}
      style={highlighted ? { boxShadow: `0 0 0 4px ${app.accentHex}55, 0 18px 34px rgba(30, 41, 59, 0.14)` } : undefined}
    >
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
              {usingFallback && <span className="fallback-pill">Respaldo Pages</span>}
            </div>
            <h2>{app.title}</h2>
            <p className="card-subtitle">{app.subtitle}</p>
          </div>

          <button
            type="button"
            className="mode-toggle-btn"
            onClick={onToggleMode}
            title="Alternar entre ilustración editorial y vista previa en vivo"
          >
            {mode === "illustration" ? "🖥️ Vista previa en vivo" : "🎨 Ver ilustración"}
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
            <OriginalAppIllustration appId={app.id} salaCode={salaCode} />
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
