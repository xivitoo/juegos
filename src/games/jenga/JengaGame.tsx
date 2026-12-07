import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundService } from '../../services/soundService';
import { SuiteStats, storageService } from '../../services/storageService';
import { useTurnTimer } from '../../hooks/useTurnTimer';
import { TurnTimerBar } from '../../components/TurnTimerBar';

export type JengaMode = 'solo' | 'local-2p' | 'local-4p';

interface JengaGameProps {
  mode: JengaMode;
  isDark: boolean;
  restartNonce: number;
  stats: SuiteStats;
  onStatsChange: (next: SuiteStats) => void;
  onMetaChange: (meta: string) => void;
}

interface PlacingAnim {
  startX: number;
  startY: number;
  startZ: number;
  startRotY: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  progress: number;
}

interface BlockState {
  id: number;
  layer: number;
  slot: 0 | 1 | 2; // left (-1), center (0), right (+1)
  extracted: boolean;
  offsetX: number;
  offsetZ: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  pullDir: 1 | -1;
  pullOffset: number;
  placingAnim: PlacingAnim | null;
  mesh: THREE.Mesh;
  // collapse kinematics
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
}

const BLOCK_W = 0.78;
const BLOCK_H = 0.48;
const BLOCK_L = 2.4;
const INITIAL_LAYERS = 16;

function createWoodTexture(seedTone: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const baseR = Math.round(210 + seedTone * 18);
  const baseG = Math.round(166 + seedTone * 14);
  const baseB = Math.round(115 + seedTone * 10);
  ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * 128;
    const alpha = 0.04 + ((i * 17) % 10) * 0.008;
    ctx.strokeStyle = `rgba(92, 52, 20, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 1 + ((i * 7) % 2);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const JengaGame: React.FC<JengaGameProps> = ({
  mode,
  isDark,
  restartNonce,
  stats,
  onStatsChange,
  onMetaChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerCount = mode === 'local-4p' ? 4 : mode === 'local-2p' ? 2 : 1;

  const [moves, setMoves] = useState(0);
  const [turnSeat, setTurnSeat] = useState(0);
  const [stability, setStability] = useState(100);
  const [collapsed, setCollapsed] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [pullPower, setPullPower] = useState(0); // 0..100 precision preview
  const [statusText, setStatusText] = useState('Toca un bloque (por debajo del piso superior) para seleccionarlo');
  const [webglError, setWebglError] = useState(false);
  const [eliminatedSeats, setEliminatedSeats] = useState<number[]>([]);
  const [forfeitWinner, setForfeitWinner] = useState<number | null>(null);
  const [roundNonce, setRoundNonce] = useState(0);

  const selectedIdRef = useRef<number | null>(null);
  const pullPowerRef = useRef(0);
  const collapsedRef = useRef(false);
  const blocksRef = useRef<BlockState[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const topLayerCountRef = useRef<{ layer: number; slots: boolean[] }>({
    layer: INITIAL_LAYERS,
    slots: [false, false, false],
  });
  const rebuildTowerRef = useRef<(() => void) | null>(null);
  const movesRef = useRef(0);
  const turnSeatRef = useRef(0);
  const eliminatedSeatsRef = useRef<number[]>([]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    pullPowerRef.current = pullPower;
  }, [pullPower]);

  useEffect(() => {
    onMetaChange(
      collapsed
        ? `Torre derrumbada · ${moves} extracciones`
        : `${moves} extracciones · Estabilidad ${stability}%`
    );
  }, [collapsed, moves, onMetaChange, stability]);

  const computeStabilityAndCollapse = useCallback((blocks: BlockState[]): { stab: number; collapse: boolean } => {
    const byLayer = new Map<number, BlockState[]>();
    for (const b of blocks) {
      if (b.extracted) continue;
      const arr = byLayer.get(b.layer) || [];
      arr.push(b);
      byLayer.set(b.layer, arr);
    }

    const sortedLayers = [...byLayer.keys()].sort((a, b) => a - b);
    let minStab = 100;
    let shouldCollapse = false;

    for (let i = 0; i < sortedLayers.length - 1; i++) {
      const layerIdx = sortedLayers[i];
      const layerBlocks = byLayer.get(layerIdx) || [];
      if (layerBlocks.length === 0) {
        shouldCollapse = true;
        minStab = 0;
        break;
      }

      // Compute center of mass of all layers strictly above layerIdx
      let aboveCount = 0;
      let comX = 0;
      let comZ = 0;
      for (let j = i + 1; j < sortedLayers.length; j++) {
        for (const ab of byLayer.get(sortedLayers[j]) || []) {
          comX += ab.baseX;
          comZ += ab.baseZ;
          aboveCount++;
        }
      }
      if (aboveCount === 0) continue;
      comX /= aboveCount;
      comZ /= aboveCount;

      const isOdd = layerIdx % 2 === 1;
      const supportCoords = layerBlocks.map((b) => (isOdd ? b.baseZ : b.baseX));
      const minSupp = Math.min(...supportCoords) - BLOCK_W * 0.47;
      const maxSupp = Math.max(...supportCoords) + BLOCK_W * 0.47;
      const testCoord = isOdd ? comZ : comX;

      // Single outer block leaves tower completely cantilevered unless very centered
      const slots = new Set(layerBlocks.map((b) => b.slot));
      if (layerBlocks.length === 1 && !slots.has(1)) {
        shouldCollapse = true;
        minStab = 0;
        break;
      }

      const margin = Math.min(testCoord - minSupp, maxSupp - testCoord);
      if (margin <= 0.03) {
        shouldCollapse = true;
        minStab = 0;
        break;
      }
      const layerStab = Math.max(8, Math.min(100, Math.round((margin / (BLOCK_W * 1.15)) * 100)));
      if (layerStab < minStab) minStab = layerStab;
    }

    return { stab: minStab, collapse: shouldCollapse };
  }, []);

  const triggerCollapse = useCallback(
    (blocks: BlockState[]) => {
      if (collapsedRef.current) return;
      collapsedRef.current = true;
      setCollapsed(true);
      setSelectedId(null);
      setStability(0);
      soundService.error();

      for (const b of blocks) {
        b.placingAnim = null;
        b.vx = (Math.random() - 0.5) * 4.5;
        b.vy = Math.random() * 1.6;
        b.vz = (Math.random() - 0.5) * 4.5;
        b.rx = (Math.random() - 0.5) * 5;
        b.ry = (Math.random() - 0.5) * 5;
        b.rz = (Math.random() - 0.5) * 5;
      }

      const score = movesRef.current;
      const loser = turnSeatRef.current;
      const soloReward = playerCount === 1 && score >= 5 ? (score >= 12 ? 20 : 10) : 0;
      const msg =
        playerCount === 1
          ? `¡Torre derrumbada! Lograste extraer ${score} bloques${
              soloReward > 0 ? ` · +${soloReward} Xoin` : ''
            }`
          : `¡Derrumbe en el turno de J${loser + 1}! Ganan los demás`;
      setStatusText(msg);

      const nextStats = storageService.updateStats((prev) => ({
        ...prev,
        jenga: {
          played: prev.jenga.played + 1,
          won: prev.jenga.won + (playerCount === 1 && score >= 5 ? 1 : playerCount > 1 ? 1 : 0),
          bestScore: Math.max(prev.jenga.bestScore, score),
        },
      }));
      onStatsChange(nextStats);
      if (soloReward > 0) {
        storageService.addXoin(soloReward, 'Partida en Jenga Solitario');
      }
    },
    [onStatsChange, playerCount]
  );

  const getHighestRestrictedLayer = useCallback((blocks: BlockState[]): number => {
    const counts = new Map<number, number>();
    let maxLayer = 0;
    for (const b of blocks) {
      if (b.extracted) continue;
      counts.set(b.layer, (counts.get(b.layer) || 0) + 1);
      if (b.layer > maxLayer) maxLayer = b.layer;
    }
    const topCount = counts.get(maxLayer) || 0;
    return topCount < 3 ? maxLayer - 1 : maxLayer;
  }, []);

  // Init Three.js WebGL scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(isDark ? 0x111111 : 0xf4f4f2);
    scene.fog = new THREE.FogExp2(isDark ? 0x111111 : 0xf4f4f2, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(0.4, container.clientWidth / Math.max(1, container.clientHeight)),
      0.1,
      100
    );
    camera.position.set(8.5, 8.2, 8.5);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6.5;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 3.8, 0);
    controls.update();
    controlsRef.current = controls;

    // Studio three-point lighting
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x3b332b, 0.7));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.5);
    keyLight.position.set(8, 15, 7);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 34;
      const d = 7;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd8e8ff, 0.65);
    rimLight.position.set(-7, 9, -8);
    scene.add(rimLight);

    // Table pedestal base
    const tableGeo = new THREE.CylinderGeometry(5.8, 6.2, 0.5, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1c1c1e : 0xe4e0d8,
      roughness: 0.72,
      metalness: 0.08,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.25;
    tableMesh.receiveShadow = true;
    scene.add(tableMesh);

    const blockGeo = new THREE.BoxGeometry(BLOCK_W * 0.985, BLOCK_H * 0.985, BLOCK_L * 0.99);
    const woodTextures = [createWoodTexture(-0.4), createWoodTexture(0), createWoodTexture(0.5)];
    const woodMaterials = woodTextures.map(
      (tex, i) =>
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.55 + i * 0.12,
          metalness: 0.03,
        })
    );
    const highlightMaterial = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
    });

    const buildTower = () => {
      for (const old of blocksRef.current) {
        scene.remove(old.mesh);
      }
      blocksRef.current = [];
      collapsedRef.current = false;
      movesRef.current = 0;
      turnSeatRef.current = 0;
      eliminatedSeatsRef.current = [];
      topLayerCountRef.current = { layer: INITIAL_LAYERS, slots: [false, false, false] };
      pullPowerRef.current = 0;
      setCollapsed(false);
      setMoves(0);
      setTurnSeat(0);
      setEliminatedSeats([]);
      setForfeitWinner(null);
      setRoundNonce((n) => n + 1);
      setStability(100);
      setSelectedId(null);
      setPullPower(0);
      setStatusText('Toca un bloque inferior al piso superior para seleccionarlo');
      controls.target.set(0, (INITIAL_LAYERS * BLOCK_H) / 2, 0);
      controls.update();

      let id = 0;
      for (let layer = 0; layer < INITIAL_LAYERS; layer++) {
        const isOdd = layer % 2 === 1;
        for (const slot of [0, 1, 2] as const) {
          const mat = woodMaterials[(layer * 3 + slot) % woodMaterials.length];
          const mesh = new THREE.Mesh(blockGeo, mat);
          const jitterX = (Math.random() - 0.5) * 0.025;
          const jitterZ = (Math.random() - 0.5) * 0.025;
          const offset = (slot - 1) * BLOCK_W;
          const posX = (isOdd ? 0 : offset) + jitterX;
          const posZ = (isOdd ? offset : 0) + jitterZ;
          const posY = layer * BLOCK_H + BLOCK_H / 2;

          mesh.position.set(posX, posY, posZ);
          mesh.rotation.set(0, isOdd ? Math.PI / 2 : 0, 0);
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = !isSoftwareGl;
          mesh.userData = { blockId: id };
          scene.add(mesh);

          blocksRef.current.push({
            id,
            layer,
            slot,
            extracted: false,
            offsetX: jitterX,
            offsetZ: jitterZ,
            baseX: posX,
            baseY: posY,
            baseZ: posZ,
            pullDir: 1,
            pullOffset: 0,
            placingAnim: null,
            mesh,
            vx: 0,
            vy: 0,
            vz: 0,
            rx: 0,
            ry: 0,
            rz: 0,
          });
          id++;
        }
      }
    };

    rebuildTowerRef.current = buildTower;
    buildTower();

    // Raycast tap detection without fighting OrbitControls drag
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (collapsedRef.current) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const candidates = blocksRef.current
        .filter((b) => !b.extracted && b.placingAnim === null)
        .map((b) => b.mesh);
      const hits = raycaster.intersectObjects(candidates, false);
      if (hits.length === 0) {
        pullPowerRef.current = 0;
        setSelectedId(null);
        setPullPower(0);
        return;
      }

      const hitId = hits[0].object.userData.blockId as number;
      const blk = blocksRef.current.find((b) => b.id === hitId);
      if (!blk) return;

      const minBlockedLayer = getHighestRestrictedLayer(blocksRef.current);
      if (blk.layer >= minBlockedLayer) {
        soundService.error();
        setStatusText('Regla Jenga: no puedes extraer de los pisos superiores');
        return;
      }

      const isOdd = blk.layer % 2 === 1;
      blk.pullDir = isOdd
        ? camera.position.x >= blk.baseX
          ? 1
          : -1
        : camera.position.z >= blk.baseZ
        ? 1
        : -1;

      soundService.tap();
      pullPowerRef.current = 0;
      setSelectedId(hitId);
      setPullPower(0);
      setStatusText(`Bloque piso ${blk.layer + 1} · Desliza la barra para sacarlo o pulsa Extraer`);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Sync selected material highlight
    const updateHighlights = () => {
      for (const b of blocksRef.current) {
        if (b.id === selectedIdRef.current && !collapsedRef.current) {
          b.mesh.material = highlightMaterial;
        } else {
          b.mesh.material = woodMaterials[(b.layer * 3 + b.slot) % woodMaterials.length];
        }
      }
    };

    // Physics / animation loop
    const timer = new THREE.Timer();
    timer.connect(document);
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) return;
          const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.max(0, Math.min(0.05, timer.getDelta()));

      updateHighlights();

      if (collapsedRef.current) {
        for (const b of blocksRef.current) {
          b.vy -= 14 * dt;
          b.mesh.position.x += b.vx * dt;
          b.mesh.position.y += b.vy * dt;
          b.mesh.position.z += b.vz * dt;
          b.mesh.rotation.x += b.rx * dt;
          b.mesh.rotation.y += b.ry * dt;
          b.mesh.rotation.z += b.rz * dt;
          if (b.mesh.position.y < BLOCK_H / 2) {
            b.mesh.position.y = BLOCK_H / 2;
            b.vy = -b.vy * 0.25;
            b.vx *= 0.72;
            b.vz *= 0.72;
            b.rx *= 0.7;
            b.ry *= 0.7;
            b.rz *= 0.7;
          }
        }
      } else {
        const pullDamp = 1 - Math.exp(-18 * dt);
        for (const b of blocksRef.current) {
          if (b.placingAnim) {
            const anim = b.placingAnim;
            anim.progress = Math.min(1, anim.progress + dt * 2.3);
            const t = anim.progress;
            const ease = t * t * (3 - 2 * t);
            const arcY = Math.sin(t * Math.PI) * (BLOCK_H * 2.4);

            b.mesh.position.x = anim.startX + (anim.targetX - anim.startX) * ease;
            b.mesh.position.z = anim.startZ + (anim.targetZ - anim.startZ) * ease;
            b.mesh.position.y = anim.startY + (anim.targetY - anim.startY) * ease + arcY;

            let rotDiff = anim.targetRotY - anim.startRotY;
            while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
            while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
            b.mesh.rotation.y = anim.startRotY + rotDiff * ease;
            b.mesh.rotation.x *= 1 - ease;
            b.mesh.rotation.z *= 1 - ease;

            if (t >= 1) {
              b.mesh.position.set(anim.targetX, anim.targetY, anim.targetZ);
              b.mesh.rotation.set(0, anim.targetRotY, 0);
              b.pullOffset = 0;
              b.placingAnim = null;
            }
            continue;
          }

          const isSelected = b.id === selectedIdRef.current;
          const targetPull = isSelected ? pullPowerRef.current / 100 : 0;
          b.pullOffset += (targetPull - b.pullOffset) * pullDamp;
          if (targetPull === 0 && Math.abs(b.pullOffset) < 0.0008) {
            b.pullOffset = 0;
          }

          const isOdd = b.layer % 2 === 1;
          const baseRotY = isOdd ? Math.PI / 2 : 0;
          if (b.pullOffset === 0) {
            b.mesh.position.set(b.baseX, b.baseY, b.baseZ);
            b.mesh.rotation.set(0, baseRotY, 0);
          } else {
            const slideDist = b.pullOffset * (BLOCK_L * 1.04);
            const wobble = Math.sin(b.pullOffset * Math.PI * 3) * 0.012 * b.pullOffset;
            const overhang = Math.max(0, (b.pullOffset - 0.6) / 0.4);
            b.mesh.position.x = b.baseX + (isOdd ? b.pullDir * slideDist : wobble);
            b.mesh.position.z = b.baseZ + (isOdd ? wobble : b.pullDir * slideDist);
            b.mesh.position.y = b.baseY + b.pullOffset * 0.02;
            b.mesh.rotation.y = baseRotY + b.pullOffset * 0.025 * b.pullDir;
            b.mesh.rotation.x = isOdd ? 0 : b.pullDir * overhang * 0.085;
            b.mesh.rotation.z = isOdd ? -b.pullDir * overhang * 0.085 : 0;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) frameId = window.setTimeout(tick, 16);
    else frameId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      timer.dispose();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      tableGeo.dispose();
      tableMat.dispose();
      blockGeo.dispose();
      for (const tex of woodTextures) tex.dispose();
      for (const mat of woodMaterials) mat.dispose();
      highlightMaterial.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [getHighestRestrictedLayer, isDark]);

  // Update scene background / fog smoothly on theme toggle without rebuilding
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const bgHex = isDark ? 0x111111 : 0xf4f4f2;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.022);
  }, [isDark]);

  // Rebuild tower on mode or restartNonce change
  useEffect(() => {
    rebuildTowerRef.current?.();
  }, [mode, restartNonce]);

  const handleExtractSelected = useCallback(() => {
    if (collapsedRef.current || selectedId === null) return;
    const blocks = blocksRef.current;
    const blk = blocks.find((b) => b.id === selectedId);
    if (!blk) return;

    const startX = blk.mesh.position.x;
    const startY = blk.mesh.position.y;
    const startZ = blk.mesh.position.z;
    const startRotY = blk.mesh.rotation.y;

    // Slight friction perturbation to nearby blocks in same layer based on randomness
    const wobble = (Math.random() - 0.5) * 0.06;
    for (const neighbor of blocks) {
      if (neighbor.layer === blk.layer && neighbor.id !== blk.id) {
        neighbor.baseX += wobble;
        neighbor.baseZ -= wobble * 0.6;
      }
    }

    // Place extracted block onto current top incomplete layer
    const topTracker = topLayerCountRef.current;
    const openSlot = topTracker.slots.findIndex((taken) => !taken);
    const placeSlot = (openSlot >= 0 ? openSlot : 0) as 0 | 1 | 2;
    topTracker.slots[placeSlot] = true;
    const targetLayer = topTracker.layer;

    const isOdd = targetLayer % 2 === 1;
    const offset = (placeSlot - 1) * BLOCK_W;
    const micro = (Math.random() - 0.5) * 0.03;
    const targetX = (isOdd ? 0 : offset) + micro;
    const targetY = targetLayer * BLOCK_H + BLOCK_H / 2;
    const targetZ = (isOdd ? offset : 0) + micro;
    const targetRotY = isOdd ? Math.PI / 2 : 0;

    blk.layer = targetLayer;
    blk.slot = placeSlot;
    blk.baseX = targetX;
    blk.baseY = targetY;
    blk.baseZ = targetZ;
    blk.pullOffset = 0;

    if (topTracker.slots.every(Boolean)) {
      topLayerCountRef.current = { layer: targetLayer + 1, slots: [false, false, false] };
    }

    // Raise camera target slightly as tower grows
    if (controlsRef.current) {
      controlsRef.current.target.y = Math.max(3.8, (targetLayer * BLOCK_H) / 2);
    }

    const { stab, collapse } = computeStabilityAndCollapse(blocks);
    movesRef.current += 1;
    setMoves(movesRef.current);
    pullPowerRef.current = 0;
    setSelectedId(null);
    setPullPower(0);

    if (collapse) {
      triggerCollapse(blocks);
      return;
    }

    blk.placingAnim = {
      startX,
      startY,
      startZ,
      startRotY,
      targetX,
      targetY,
      targetZ,
      targetRotY,
      progress: 0,
    };

    soundService.step();
    setStability(stab);
    const elimSet = new Set(eliminatedSeatsRef.current);
    let nextSeat = (turnSeatRef.current + 1) % playerCount;
    for (let step = 0; step < playerCount; step++) {
      if (!elimSet.has(nextSeat)) break;
      nextSeat = (nextSeat + 1) % playerCount;
    }
    turnSeatRef.current = nextSeat;
    setTurnSeat(nextSeat);
    setStatusText(
      playerCount === 1
        ? `Bloque colocado en piso ${targetLayer + 1} · Estabilidad ${stab}%`
        : `Turno de J${nextSeat + 1} · Piso ${targetLayer + 1} · Estabilidad ${stab}%`
    );
  }, [computeStabilityAndCollapse, playerCount, selectedId, triggerCollapse]);

  const turnTimer = useTurnTimer({
    enabled: playerCount > 1 && !collapsed && forfeitWinner === null,
    isTurnActive: playerCount > 1 && !collapsed && forfeitWinner === null,
    turnKey: `${turnSeat}-${moves}-${eliminatedSeats.join(',')}`,
    strikeKey: turnSeat,
    durationSec: 35,
    resetKey: `${mode}-${restartNonce}-${roundNonce}`,
    onTimeout: () => {
      if (collapsedRef.current || forfeitWinner !== null || playerCount <= 1) return;
      soundService.step();
      pullPowerRef.current = 0;
      setSelectedId(null);
      setPullPower(0);
      const elimSet = new Set(eliminatedSeatsRef.current);
      let nextSeat = (turnSeatRef.current + 1) % playerCount;
      for (let step = 0; step < playerCount; step++) {
        if (!elimSet.has(nextSeat)) break;
        nextSeat = (nextSeat + 1) % playerCount;
      }
      turnSeatRef.current = nextSeat;
      setTurnSeat(nextSeat);
      setStatusText(`Tiempo agotado · Turno de J${nextSeat + 1}`);
    },
    onForfeit: () => {
      if (collapsedRef.current || forfeitWinner !== null || playerCount <= 1) return;
      pullPowerRef.current = 0;
      setSelectedId(null);
      setPullPower(0);
      const lostSeat = turnSeatRef.current;
      const nextElim = Array.from(new Set([...eliminatedSeatsRef.current, lostSeat]));
      eliminatedSeatsRef.current = nextElim;
      setEliminatedSeats(nextElim);

      const alive: number[] = [];
      for (let s = 0; s < playerCount; s++) {
        if (!nextElim.includes(s)) alive.push(s);
      }

      if (alive.length <= 1) {
        const winnerIdx = alive[0] ?? (lostSeat === 0 ? 1 : 0);
        soundService.win();
        setForfeitWinner(winnerIdx);
        setStatusText(`J${lostSeat + 1} perdió 2 turnos · ¡Victoria para J${winnerIdx + 1}!`);
        const nextStats = storageService.updateStats((prev) => ({
          ...prev,
          jenga: {
            played: prev.jenga.played + 1,
            won: prev.jenga.won + 1,
            bestScore: Math.max(prev.jenga.bestScore, movesRef.current),
          },
        }));
        onStatsChange(nextStats);
      } else {
        soundService.error();
        let nextSeat = (lostSeat + 1) % playerCount;
        for (let step = 0; step < playerCount; step++) {
          if (!nextElim.includes(nextSeat)) break;
          nextSeat = (nextSeat + 1) % playerCount;
        }
        turnSeatRef.current = nextSeat;
        setTurnSeat(nextSeat);
        setStatusText(`J${lostSeat + 1} eliminado por 2 turnos sin jugar · Turno J${nextSeat + 1}`);
      }
    },
  });

  const handleRestart = () => {
    soundService.tap();
    rebuildTowerRef.current?.();
  };

  return (
    <div className="w-full h-full flex flex-col max-w-4xl mx-auto px-2.5 sm:px-6 pb-2 gap-2 overflow-y-auto native-scroll">
      {playerCount > 1 && (
        <TurnTimerBar timer={turnTimer} label={`Turno de J${turnSeat + 1}`} compact />
      )}

      {/* Compact HUD */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          {playerCount > 1 && (
            <span className="font-bold text-neutral-950 dark:text-white shrink-0">
              Turno: J{turnSeat + 1}
            </span>
          )}
          <span className="font-mono-tabular font-semibold text-neutral-600 dark:text-neutral-300 truncate">
            Bloques: {moves} · Récord: {stats.jenga.bestScore}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Estabilidad
          </span>
          <div className="w-16 sm:w-24 h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                stability > 55
                  ? 'bg-emerald-500'
                  : stability > 25
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${stability}%` }}
            />
          </div>
          <span className="font-mono-tabular font-bold text-[11px] text-neutral-950 dark:text-white w-8 text-right">
            {stability}%
          </span>
        </div>
      </div>

      {/* 3D WebGL Viewport */}
      <div className="relative flex-1 min-h-[200px] rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-[#111111]">
        <div ref={mountRef} className="w-full h-full touch-none" />

        {webglError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-neutral-100 dark:bg-[#171717]">
            <p className="text-sm font-bold text-neutral-950 dark:text-white">
              WebGL no disponible en este navegador
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Activa la aceleración por hardware para visualizar la torre 3D interactiva.
            </p>
          </div>
        )}

        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex justify-between items-start gap-2">
          <div className="rounded-xl bg-white/85 dark:bg-black/65 backdrop-blur-sm border border-black/10 dark:border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-neutral-900 dark:text-neutral-100 max-w-xs">
            {statusText}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="shrink-0 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#171717] px-3 py-2 flex items-center justify-between gap-2">
        {forfeitWinner !== null ? (
          <>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 truncate">
              ¡Victoria para J{forfeitWinner + 1} por tiempo del rival!
            </span>
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98]"
            >
              Reconstruir torre
            </button>
          </>
        ) : collapsed ? (
          <>
            <span className="text-xs font-bold text-red-600 dark:text-red-400 truncate">
              Torre derribada · {moves} bloques extraídos
            </span>
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[44px] px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98]"
            >
              Reconstruir torre
            </button>
          </>
        ) : selectedId !== null ? (
          <>
            <div className="flex-1 min-w-0 flex items-center gap-2">
              <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 shrink-0 hidden sm:inline">
                Desliza:
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={pullPower}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  pullPowerRef.current = v;
                  setPullPower(v);
                  if (v >= 95) handleExtractSelected();
                }}
                aria-label="Deslizar bloque para extraer"
                className="flex-1 min-w-0 accent-neutral-900 dark:accent-white"
              />
              <span className="font-mono-tabular text-[11px] font-bold text-neutral-600 dark:text-neutral-300 w-9 text-right shrink-0">
                {pullPower}%
              </span>
            </div>
            <button
              type="button"
              onClick={handleExtractSelected}
              className="min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 text-xs font-bold hover:opacity-90 active:scale-[0.98] shrink-0"
            >
              Extraer bloque
            </button>
          </>
        ) : (
          <div className="w-full flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="truncate">Arrastra para girar 360° · Toca cualquier bloque para extraerlo</span>
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[40px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-200 shrink-0"
            >
              Reiniciar
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
