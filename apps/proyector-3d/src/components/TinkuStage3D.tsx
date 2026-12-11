import { useEffect, useRef } from "react";
import * as THREE from "three";
import { MESAS_AULA, MESA_DESIGN, type MesaId, type SessionState } from "@tinkuaula/shared-schemas";

export type CameraPreset = "panoramica" | "pedestales" | "calma";

interface TinkuStage3DProps {
  state: SessionState;
  cameraPreset: CameraPreset;
  activeTurnMesa: MesaId | null;
}

function disposeGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0]!;
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}

function createWarmSkyTexture(highContrast: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (highContrast) {
      grad.addColorStop(0, "#FFF9DB");
      grad.addColorStop(1, "#FFF9DB");
    } else {
      grad.addColorStop(0, "#B8E1F4");
      grad.addColorStop(0.55, "#FDF1DC");
      grad.addColorStop(1, "#FFFDF8");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMesaEmblem3D(mesaId: MesaId): THREE.Object3D {
  const design = MESA_DESIGN[mesaId];
  const mat = new THREE.MeshStandardMaterial({
    color: design.colorHex,
    emissive: design.colorHex,
    emissiveIntensity: 0.22,
    roughness: 0.32,
    metalness: 0.08,
  });

  switch (design.shape) {
    case "circle": {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 28), mat);
      mesh.rotation.x = Math.PI / 2;
      return mesh;
    }
    case "triangle":
      return new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.72, 3), mat);
    case "square":
      return new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), mat);
    case "diamond":
      return new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), mat);
    case "hexagon":
      return new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.46, 6), mat);
    case "star": {
      const grp = new THREE.Group();
      const a = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
      const b = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mat);
      b.rotation.y = Math.PI / 4;
      b.rotation.x = Math.PI / 4;
      grp.add(a, b);
      return grp;
    }
  }
}

export function TinkuStage3D({ state, cameraPreset, activeTurnMesa }: TinkuStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SessionState>(state);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const turnMesaRef = useRef<MesaId | null>(activeTurnMesa);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const skyTexRef = useRef<THREE.CanvasTexture | null>(null);

  const animRef = useRef<{
    waterGeo?: THREE.PlaneGeometry;
    waterBaseY?: Float32Array;
    emblems: { mesaId: MesaId; obj: THREE.Object3D; baseY: number; halo: THREE.Mesh; sparkles?: THREE.Points }[];
    focalObjects: THREE.Object3D[];
    breathingSphere?: THREE.Mesh;
  }>({ emblems: [], focalObjects: [] });

  stateRef.current = state;
  presetRef.current = cameraPreset;
  turnMesaRef.current = activeTurnMesa;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const skyTex = createWarmSkyTexture(false);
    skyTexRef.current = skyTex;
    scene.background = skyTex;
    scene.fog = new THREE.FogExp2("#F6EFE3", 0.015);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      140
    );
    camera.position.set(0, 5.8, 13.4);
    camera.lookAt(0, 1.35, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight("#FFFDF8", "#CBD5E1", 1.2);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight("#FFF4DF", 1.35);
    sunLight.position.set(10, 16, 10);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    // Agua costera con ondulación suave
    const waterGeo = new THREE.PlaneGeometry(42, 30, 28, 20);
    waterGeo.rotateX(-Math.PI / 2);
    const waterPos = waterGeo.attributes.position as THREE.BufferAttribute;
    const baseY = new Float32Array(waterPos.count);
    for (let i = 0; i < waterPos.count; i++) {
      baseY[i] = waterPos.getY(i);
    }
    const waterMat = new THREE.MeshStandardMaterial({
      color: "#7AC2DF",
      roughness: 0.25,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(0, -0.35, 2.5);
    scene.add(waterMesh);
    animRef.current.waterGeo = waterGeo;
    animRef.current.waterBaseY = baseY;

    // Isla costera / pradera natural chilena
    const islandGeo = new THREE.CylinderGeometry(7.6, 8.6, 0.72, 48);
    const islandMat = new THREE.MeshStandardMaterial({ color: "#DFD7C1", roughness: 0.85 });
    const island = new THREE.Mesh(islandGeo, islandMat);
    island.position.y = -0.32;
    island.receiveShadow = true;
    scene.add(island);

    const meadowGeo = new THREE.CylinderGeometry(7.0, 7.3, 0.14, 48);
    const meadowMat = new THREE.MeshStandardMaterial({ color: "#C6DFC8", roughness: 0.9 });
    const meadow = new THREE.Mesh(meadowGeo, meadowMat);
    meadow.position.y = 0.06;
    meadow.receiveShadow = true;
    scene.add(meadow);

    // Rocas costeras estilizadas alrededor de la orilla
    const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: "#94A3B8", roughness: 0.92 });
    const rockCoords: [number, number, number, number][] = [
      [-7.2, -0.05, 2.4, 1.2],
      [-6.5, -0.1, 3.3, 0.75],
      [7.1, -0.04, 2.1, 1.35],
      [6.4, -0.12, 3.2, 0.8],
      [-5.6, -0.08, -4.6, 1.1],
      [5.8, -0.06, -4.3, 1.0],
    ];
    rockCoords.forEach(([x, y, z, s]) => {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(x, y, z);
      rock.scale.set(s * 1.2, s * 0.7, s);
      scene.add(rock);
    });

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    dynamicGroupRef.current = dynamicGroup;

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    const clock = new THREE.Clock();
    const targetCamPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;
      const preset = presetRef.current;
      const turnMesa = turnMesaRef.current;

      const isCalm = preset === "calma" || s.paused || reducedMotion;
      const motionFactor = isCalm ? 0.1 : s.udlMode === "lectura_facil" ? 0.35 : 1;

      if (preset === "pedestales") {
        targetCamPos.set(0, 3.7, 9.2);
        targetLook.set(0, 1.15, 2.2);
      } else if (preset === "calma") {
        targetCamPos.set(0, 7.5, 14.8);
        targetLook.set(0, 1.4, 0);
      } else {
        targetCamPos.set(0, 5.8, 13.4);
        targetLook.set(0, 1.35, 0);
      }
      camera.position.lerp(targetCamPos, 0.05);
      camera.lookAt(targetLook);

      // Ondulación suave del agua costera
      if (animRef.current.waterGeo && animRef.current.waterBaseY && !isCalm) {
        const pos = animRef.current.waterGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          const z = pos.getZ(i);
          const wave = Math.sin(x * 0.35 + t * 1.1) * 0.09 + Math.cos(z * 0.4 + t * 0.85) * 0.07;
          pos.setY(i, (animRef.current.waterBaseY[i] ?? 0) + wave);
        }
        pos.needsUpdate = true;
      }

      // Emblemas 3D de Mesa 1..6 con pulso luminoso y partículas suaves
      const latestMesa = s.recentContributions[0]?.mesaId ?? null;
      animRef.current.emblems.forEach((entry, idx) => {
        const isHighlighted = entry.mesaId === turnMesa || entry.mesaId === latestMesa;
        entry.obj.rotation.y += (isHighlighted ? 0.028 : 0.01) * motionFactor;
        entry.obj.position.y =
          entry.baseY + Math.sin(t * (isHighlighted ? 2.8 : 1.4) + idx) * (isHighlighted ? 0.16 : 0.06) * motionFactor;

        const haloScale = isHighlighted ? 1.15 + Math.sin(t * 3.4) * 0.18 : 0.88;
        entry.halo.scale.setScalar(haloScale);

        if (entry.sparkles) {
          entry.sparkles.visible = isHighlighted && !isCalm;
          entry.sparkles.rotation.y = t * 0.9;
          entry.sparkles.position.y = ((t * 0.7) % 1.4);
        }
      });

      if (animRef.current.breathingSphere) {
        animRef.current.breathingSphere.scale.setScalar(1 + Math.sin(t * 0.8) * (isCalm ? 0.12 : 0.28));
      }

      animRef.current.focalObjects.forEach((obj, idx) => {
        obj.rotation.y += 0.008 * motionFactor;
        obj.position.y += Math.sin(t * 1.2 + idx) * 0.002 * motionFactor;
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      disposeGroup(dynamicGroup);
      waterGeo.dispose();
      waterMat.dispose();
      islandGeo.dispose();
      islandMat.dispose();
      meadowGeo.dispose();
      meadowMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      skyTexRef.current?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Reconstruir entorno chileno + hemiciclo de 6 pedestales Okabe-Ito
  useEffect(() => {
    const group = dynamicGroupRef.current;
    const scene = sceneRef.current;
    if (!group || !scene) return;

    disposeGroup(group);
    animRef.current.emblems = [];
    animRef.current.focalObjects = [];
    animRef.current.breathingSphere = undefined;

    const isHighContrast = state.udlMode === "alto_contraste";
    skyTexRef.current?.dispose();
    const nextSky = createWarmSkyTexture(isHighContrast);
    skyTexRef.current = nextSky;
    scene.background = nextSky;

    // Cordillera + árboles nativos chilenos (araucarias y peumos) de fondo
    for (let i = -2; i <= 2; i++) {
      const peakH = 2.8 + (2 - Math.abs(i)) * 0.9;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, peakH, 6),
        new THREE.MeshStandardMaterial({ color: isHighContrast ? "#CBD5E1" : "#94A3B8", roughness: 0.9 })
      );
      peak.position.set(i * 1.9, peakH / 2 - 0.1, -4.4);
      group.add(peak);
    }

    const activeCount = Math.max(2, state.recentContributions.length + 2);
    const treePositions: [number, number][] = [
      [-4.8, -2.5],
      [-3.1, -3.2],
      [3.3, -3.1],
      [4.9, -2.3],
      [-1.7, -3.6],
      [1.8, -3.5],
      [-5.5, -0.7],
      [5.5, -0.6],
    ];
    treePositions.slice(0, Math.min(treePositions.length, activeCount + 2)).forEach(([tx, tz], i) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 1.5, 8),
        new THREE.MeshStandardMaterial({ color: "#8B5A2B" })
      );
      trunk.position.y = 0.75;
      tree.add(trunk);

      const canopy1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.82, 0.95, 8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? "#2A7B5C" : "#009E73", roughness: 0.7 })
      );
      canopy1.position.y = 1.6;
      tree.add(canopy1);

      const canopy2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 0.75, 8),
        new THREE.MeshStandardMaterial({ color: "#2A7B5C", roughness: 0.7 })
      );
      canopy2.position.y = 2.15;
      tree.add(canopy2);

      tree.scale.setScalar(0.75 + (state.sceneProgress / 100) * 0.45);
      tree.position.set(tx, 0.08, tz);
      group.add(tree);
    });

    // Elemento central temático según asignatura / escena
    if (state.sceneType === "cuerpo_movimiento") {
      const breath = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15, 2),
        new THREE.MeshStandardMaterial({ color: "#56B4E9", roughness: 0.28 })
      );
      breath.position.set(0, 1.85, -0.9);
      group.add(breath);
      animRef.current.breathingSphere = breath;
    } else if (state.sceneType === "laboratorio_numerico") {
      const totem = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.1),
        new THREE.MeshStandardMaterial({ color: "#1D6FA5", roughness: 0.32 })
      );
      totem.position.set(0, 1.55, -0.9);
      group.add(totem);
      animRef.current.focalObjects.push(totem);
    } else if (state.sceneType === "taller_arte_musica") {
      const knot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.85, 0.22, 72, 14),
        new THREE.MeshStandardMaterial({ color: "#D95D39", roughness: 0.3 })
      );
      knot.position.set(0, 1.8, -0.9);
      group.add(knot);
      animRef.current.focalObjects.push(knot);
    } else {
      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 24, 24),
        new THREE.MeshStandardMaterial({ color: "#E69F00", emissive: "#C97A16", emissiveIntensity: 0.35 })
      );
      sun.position.set(3.8, 4.4, -3.4);
      group.add(sun);
      animRef.current.focalObjects.push(sun);
    }

    // 6 PEDESTALES EN HEMICICLO mirando al curso (Mesa 1 a Mesa 6)
    MESAS_AULA.forEach((mesaId, idx) => {
      const design = MESA_DESIGN[mesaId];
      const tState = state.tables[mesaId];
      const isTurn = activeTurnMesa === mesaId;
      const hasContrib = tState.contributionsCount > 0;

      // Arco en hemiciclo de -72° a +72° frente a la cámara
      const arcAngle = (-72 + (idx / 5) * 144) * (Math.PI / 180);
      const radius = 4.65;
      const px = Math.sin(arcAngle) * radius;
      const pz = Math.cos(arcAngle) * radius * 0.72 + 0.5;
      const podHeight = 0.52 + Math.min(1.15, tState.contributionsCount * 0.22) + (isTurn ? 0.2 : 0);

      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.72, podHeight, 24),
        new THREE.MeshStandardMaterial({
          color: hasContrib || isTurn ? "#FFFDF8" : "#ECE4D3",
          roughness: 0.55,
        })
      );
      pod.position.set(px, podHeight / 2 + 0.08, pz);
      pod.castShadow = true;
      group.add(pod);

      // Aro luminoso de color Okabe-Ito rodeando el pedestal
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.76, 0.07, 12, 32),
        new THREE.MeshStandardMaterial({
          color: design.colorHex,
          emissive: design.colorHex,
          emissiveIntensity: hasContrib || isTurn ? 0.6 : 0.12,
        })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(px, podHeight + 0.14, pz);
      group.add(halo);

      // Figura geométrica 3D coronando el pedestal
      const emblem = createMesaEmblem3D(mesaId);
      const baseY = podHeight + 0.82;
      emblem.position.set(px, baseY, pz);
      group.add(emblem);

      // Partículas suaves ascendentes para mesa activa / en turno
      const pCount = 24;
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const a = (i / pCount) * Math.PI * 2;
        const r = 0.35 + (i % 3) * 0.22;
        pPos[i * 3] = px + Math.cos(a) * r;
        pPos[i * 3 + 1] = podHeight + 0.2 + (i / pCount) * 1.4;
        pPos[i * 3 + 2] = pz + Math.sin(a) * r;
      }
      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: design.colorHex,
        size: 0.16,
        transparent: true,
        opacity: 0.85,
      });
      const sparkles = new THREE.Points(pGeo, pMat);
      sparkles.visible = hasContrib || isTurn;
      group.add(sparkles);

      animRef.current.emblems.push({ mesaId, obj: emblem, baseY, halo, sparkles });
    });
  }, [
    state.sceneType,
    state.udlMode,
    state.sceneProgress,
    state.recentContributions.length,
    state.tables,
    activeTurnMesa,
  ]);

  return <div ref={containerRef} className="tinku-stage-3d" aria-label="Escenario 3D Colectivo TinkuAula" />;
}
