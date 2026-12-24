import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import { geoEquirectangular, geoPath } from 'd3-geo';
import landAtlas from 'world-atlas/land-110m.json';
import {
  AlertTriangle,
  Bird,
  Droplets,
  Home,
  Minus,
  Plus,
  RotateCcw,
  Trees,
} from 'lucide-react';
import type { PlanetaryEra, Sector } from '../lib/database.types';
import {
  BIOME_LABELS,
  ERA_META,
  HAZARD_META,
  SECTOR_LEGEND,
  getSectorStatusLabel,
  getSectorSurfaceColor,
} from '../lib/v2Constants';

interface Globe3DProps {
  sectors: Sector[];
  era: PlanetaryEra;
  selectedSectorId: string | null;
  homeSectorId: string | null;
  focusRequest: { sectorId: string; nonce: number } | null;
  drawerOpen?: boolean;
  onSelectSector: (sector: Sector) => void;
}

interface HoveredSector {
  sector: Sector;
  x: number;
  y: number;
}

interface BirdAgent {
  anchor: THREE.Vector3;
  tangentU: THREE.Vector3;
  tangentV: THREE.Vector3;
  orbitRadius: number;
  altitude: number;
  speed: number;
  phase: number;
  scale: number;
}

interface CritterAgent {
  anchor: THREE.Vector3;
  tangentU: THREE.Vector3;
  tangentV: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
}

const GLOBE_RADIUS = 2.0;
const UP = new THREE.Vector3(0, 1, 0);

function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function buildTangentFrame(normal: THREE.Vector3): { u: THREE.Vector3; v: THREE.Vector3 } {
  const ref = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP;
  const u = new THREE.Vector3().crossVectors(ref, normal).normalize();
  const v = new THREE.Vector3().crossVectors(normal, u).normalize();
  return { u, v };
}

function createPhysicalEarthTexture(era: PlanetaryEra): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const eraInfo = ERA_META[era];
    // Océan profond avec léger dégradé polaire
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#182b36');
    grad.addColorStop(0.18, eraInfo.oceanColor);
    grad.addColorStop(0.5, eraInfo.oceanColor);
    grad.addColorStop(0.82, eraInfo.oceanColor);
    grad.addColorStop(1, '#182b36');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Continents physiques uniquement (world-atlas/land-110m.json — zéro frontière politique)
    const topology = landAtlas as unknown as Topology<{
      land: GeometryCollection;
    }>;
    const landGeo = feature(
      topology,
      topology.objects.land
    ) as unknown as FeatureCollection<Geometry>;

    const projection = geoEquirectangular()
      .scale(width / (2 * Math.PI))
      .translate([width / 2, height / 2]);
    const pathGen = geoPath(projection, ctx);

    ctx.beginPath();
    pathGen(landGeo);
    const landBase =
      era === 1
        ? '#2a2928'
        : era === 2
        ? '#2c352f'
        : era === 3
        ? '#263d31'
        : '#234a37';
    ctx.fillStyle = landBase;
    ctx.fill();

    ctx.lineWidth = 1.1;
    ctx.strokeStyle =
      era === 1
        ? 'rgba(130, 155, 165, 0.22)'
        : 'rgba(110, 195, 215, 0.34)';
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function createBirdGeometry(): THREE.BufferGeometry {
  // Silhouette origami minimaliste en V (deux ailes déployées)
  const positions = new Float32Array([
    0.0, 0.0, 0.018,   -0.026, 0.008, -0.008,   0.0, 0.002, -0.005,
    0.0, 0.0, 0.018,    0.0, 0.002, -0.005,     0.026, 0.008, -0.008,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function Globe3D({
  sectors,
  era,
  selectedSectorId,
  homeSectorId,
  focusRequest,
  drawerOpen = false,
  onSelectSector,
}: Globe3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<HoveredSector | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs mutables pour synchroniser React → boucle Three.js sans recréer le contexte WebGL
  const sectorsRef = useRef<Sector[]>(sectors);
  const onSelectRef = useRef(onSelectSector);
  const selectedIdRef = useRef<string | null>(selectedSectorId);
  const homeIdRef = useRef<string | null>(homeSectorId);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const flyTargetRef = useRef<{
    targetPos: THREE.Vector3;
    active: boolean;
  }>({ targetPos: new THREE.Vector3(), active: false });

  // Références aux objets dynamiques de la scène
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const hexMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const oceanMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const atmosphereUniformsRef = useRef<{ uColor: { value: THREE.Color } } | null>(null);
  const hazeMaterialRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const hoverRingRef = useRef<THREE.Mesh | null>(null);
  const homeGroupRef = useRef<THREE.Group | null>(null);
  const birdMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const critterMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const hazardMeshesRef = useRef<THREE.Mesh[]>([]);
  const birdAgentsRef = useRef<BirdAgent[]>([]);
  const critterAgentsRef = useRef<CritterAgent[]>([]);

  sectorsRef.current = sectors;
  onSelectRef.current = onSelectSector;
  selectedIdRef.current = selectedSectorId;
  homeIdRef.current = homeSectorId;

  const sectorIndexById = useMemo(() => {
    const map = new Map<string, number>();
    sectors.forEach((s, idx) => map.set(s.id, idx));
    return map;
  }, [sectors]);

  const activeHazardsCount = useMemo(
    () => sectors.filter((s) => s.active_hazard !== null).length,
    [sectors]
  );

  // Fonction d'animation fluide de la caméra vers un secteur donné
  const flyToSector = (sector: Sector, distance = 3.15) => {
    const dir = latLonToVector3(sector.lat, sector.lon, 1).normalize();
    flyTargetRef.current = {
      targetPos: dir.multiplyScalar(distance),
      active: true,
    };
  };

  // Initialisation unique du moteur Three.js
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL indisponible sur cet appareil.');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0.6, 1.45, 5.15);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 2.68;
    controls.maxDistance = 7.2;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.35;
    controlsRef.current = controls;

    // Stoppe l'auto-rotation et le fly-to dès que l'utilisateur touche le globe
    const stopAutoMotion = () => {
      controls.autoRotate = false;
      flyTargetRef.current.active = false;
    };
    controls.addEventListener('start', stopAutoMotion);

    // Éclairage solaire + ambiance hémisphérique équilibrée (lisibilité jour & nuit)
    const hemiLight = new THREE.HemisphereLight('#c4e0ee', '#283640', 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff2dc', 1.65);
    sunLight.position.set(7, 4, 6);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#6cb9d6', 0.85);
    rimLight.position.set(-6, -2, -5);
    scene.add(rimLight);

    // Champ d'étoiles discret
    const starCount = 850;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 18 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#d9eae6',
      size: 0.07,
      transparent: true,
      opacity: 0.65,
      sizeAttenuation: true,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // Sphère océanique + continents physiques (sans aucune frontière)
    const oceanGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64);
    const initialTex = createPhysicalEarthTexture(era);
    const oceanMat = new THREE.MeshStandardMaterial({
      map: initialTex,
      roughness: 0.65,
      metalness: 0.08,
    });
    oceanMaterialRef.current = oceanMat;
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    scene.add(oceanMesh);

    // Voile de cendres atmosphériques (s'efface au fil des Ères)
    const hazeGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.016, 48, 48);
    const hazeMat = new THREE.MeshBasicMaterial({
      color: ERA_META[era].atmosphereColor,
      transparent: true,
      opacity: ERA_META[era].hazeOpacity * 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    hazeMaterialRef.current = hazeMat;
    const hazeMesh = new THREE.Mesh(hazeGeo, hazeMat);
    scene.add(hazeMesh);

    // Halo atmosphérique Fresnel doux (FrontSide : dégradé progressif à l'horizon)
    const atmoUniforms = {
      uColor: { value: new THREE.Color(ERA_META[era].atmosphereColor) },
    };
    atmosphereUniformsRef.current = atmoUniforms;
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.055, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: atmoUniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 3.8);
          float alpha = smoothstep(0.08, 0.92, rim) * 0.68;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);

    // Groupe dynamique (hexagones, verdure, eaux, constructions, faune, aléas)
    const dynamicGroup = new THREE.Group();
    dynamicGroupRef.current = dynamicGroup;
    scene.add(dynamicGroup);

    // Anneaux fins de sélection et de survol
    const ringGeo = new THREE.RingGeometry(0.102, 0.109, 6);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: '#f2faf5',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const selectionRing = new THREE.Mesh(ringGeo, selRingMat);
    selectionRing.visible = false;
    selectionRingRef.current = selectionRing;
    scene.add(selectionRing);

    const hoverRingMat = new THREE.MeshBasicMaterial({
      color: '#8de5bb',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const hoverRing = new THREE.Mesh(ringGeo, hoverRingMat);
    hoverRing.visible = false;
    hoverRingRef.current = hoverRing;
    scene.add(hoverRing);

    // Balise dorée du Refuge d'attache
    const homeGroup = new THREE.Group();
    const homeHaloGeo = new THREE.RingGeometry(0.09, 0.13, 24);
    const homeHaloMat = new THREE.MeshBasicMaterial({
      color: '#f5cf76',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const homeHalo = new THREE.Mesh(homeHaloGeo, homeHaloMat);
    const homePillarGeo = new THREE.CylinderGeometry(0.008, 0.015, 0.19, 8);
    homePillarGeo.rotateX(Math.PI / 2);
    const homePillarMat = new THREE.MeshBasicMaterial({
      color: '#ffe094',
      transparent: true,
      opacity: 0.85,
    });
    const homePillar = new THREE.Mesh(homePillarGeo, homePillarMat);
    homePillar.position.z = 0.1;
    homeGroup.add(homeHalo);
    homeGroup.add(homePillar);
    homeGroup.visible = false;
    homeGroupRef.current = homeGroup;
    scene.add(homeGroup);

    // Raycasting souris / tactile
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const pickSector = (clientX: number, clientY: number): Sector | null => {
      const hexMesh = hexMeshRef.current;
      if (!hexMesh) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObject(hexMesh, false);
      if (hits.length === 0 || hits[0].instanceId === undefined) return null;
      const sector = sectorsRef.current[hits[0].instanceId];
      return sector ?? null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const hit = pickSector(e.clientX, e.clientY);
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHovered({ sector: hit, x: e.clientX, y: e.clientY });

        const pos = latLonToVector3(hit.lat, hit.lon, GLOBE_RADIUS + 0.044);
        hoverRing.position.copy(pos);
        hoverRing.lookAt(pos.clone().multiplyScalar(2));
        hoverRing.visible = true;
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHovered(null);
        hoverRing.visible = false;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 7) return; // C'était un glissement pour faire tourner le globe

      const hit = pickSector(e.clientX, e.clientY);
      if (hit) {
        onSelectRef.current(hit);
      }
    };

    const handlePointerLeave = () => {
      setHovered(null);
      hoverRing.visible = false;
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Resize réactif
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Boucle d'animation (60 fps) : oiseaux, faune, pulsations d'aléas, fly-to
    const dummy = new THREE.Object3D();
    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Animation fly-to caméra
      if (flyTargetRef.current.active) {
        camera.position.lerp(flyTargetRef.current.targetPos, 0.08);
        if (camera.position.distanceTo(flyTargetRef.current.targetPos) < 0.03) {
          flyTargetRef.current.active = false;
        }
      }

      // Animation des oiseaux en vol autour des secteurs vivants
      const birdMesh = birdMeshRef.current;
      const birds = birdAgentsRef.current;
      if (birdMesh && birds.length > 0) {
        for (let i = 0; i < birds.length; i++) {
          const b = birds[i];
          const angle = t * b.speed + b.phase;
          const nextAngle = angle + 0.08;
          const bob = Math.sin(t * 4.5 + b.phase * 2) * 0.006;

          const pos = b.anchor
            .clone()
            .multiplyScalar(b.altitude + bob)
            .addScaledVector(b.tangentU, Math.cos(angle) * b.orbitRadius)
            .addScaledVector(b.tangentV, Math.sin(angle) * b.orbitRadius);

          const ahead = b.anchor
            .clone()
            .multiplyScalar(b.altitude + bob)
            .addScaledVector(b.tangentU, Math.cos(nextAngle) * b.orbitRadius)
            .addScaledVector(b.tangentV, Math.sin(nextAngle) * b.orbitRadius);

          dummy.position.copy(pos);
          dummy.up.copy(b.anchor);
          dummy.lookAt(ahead);
          dummy.scale.setScalar(b.scale);
          dummy.updateMatrix();
          birdMesh.setMatrixAt(i, dummy.matrix);
        }
        birdMesh.instanceMatrix.needsUpdate = true;
      }

      // Animation douce de la faune terrestre sur les secteurs verts
      const critterMesh = critterMeshRef.current;
      const critters = critterAgentsRef.current;
      if (critterMesh && critters.length > 0) {
        for (let i = 0; i < critters.length; i++) {
          const c = critters[i];
          const angle = t * c.speed + c.phase;
          const pos = c.anchor
            .clone()
            .multiplyScalar(GLOBE_RADIUS + 0.036)
            .addScaledVector(c.tangentU, Math.cos(angle) * c.radius)
            .addScaledVector(c.tangentV, Math.sin(angle) * c.radius);
          dummy.position.copy(pos);
          dummy.quaternion.setFromUnitVectors(UP, c.anchor);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          critterMesh.setMatrixAt(i, dummy.matrix);
        }
        critterMesh.instanceMatrix.needsUpdate = true;
      }

      // Pulsation des anneaux d'aléas climatiques
      for (let i = 0; i < hazardMeshesRef.current.length; i++) {
        const hm = hazardMeshesRef.current[i];
        const pulse = 1 + Math.sin(t * 3.4 + i) * 0.18;
        hm.scale.set(pulse, pulse, 1);
      }

      // Pulsation douce du Refuge d'attache
      if (homeGroup.visible) {
        const s = 1 + Math.sin(t * 2.5) * 0.14;
        homeHalo.scale.set(s, s, 1);
      }

      // Rotation ultra-lente du voile de cendres
      hazeMesh.rotation.y = t * 0.012;

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', stopAutoMotion);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      initialTex.dispose();
      oceanGeo.dispose();
      oceanMat.dispose();
      hazeGeo.dispose();
      hazeMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      ringGeo.dispose();
      selRingMat.dispose();
      hoverRingMat.dispose();
      homeHaloGeo.dispose();
      homeHaloMat.dispose();
      homePillarGeo.dispose();
      homePillarMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mise à jour de l'atmosphère et de la texture terrestre lorsque l'Ère change
  useEffect(() => {
    const eraInfo = ERA_META[era];
    if (atmosphereUniformsRef.current) {
      atmosphereUniformsRef.current.uColor.value.set(eraInfo.atmosphereColor);
    }
    if (hazeMaterialRef.current) {
      hazeMaterialRef.current.color.set(eraInfo.atmosphereColor);
      hazeMaterialRef.current.opacity = eraInfo.hazeOpacity * 0.35;
    }
    if (oceanMaterialRef.current) {
      const prevMap = oceanMaterialRef.current.map;
      oceanMaterialRef.current.map = createPhysicalEarthTexture(era);
      oceanMaterialRef.current.needsUpdate = true;
      prevMap?.dispose();
    }
  }, [era]);

  // Reconstruction performante des InstancedMesh vivants (hexagones, verdure, eaux, refuges, faune, aléas)
  useEffect(() => {
    const group = dynamicGroupRef.current;
    if (!group || sectors.length === 0) return;

    // Nettoie les anciens meshes dynamiques
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.InstancedMesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
    hazardMeshesRef.current = [];
    birdAgentsRef.current = [];
    critterAgentsRef.current = [];

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Hexagones géodésiques (1 instance par secteur)
    const hexGeo = new THREE.CylinderGeometry(0.095, 0.102, 0.028, 6);
    const hexMat = new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.08,
    });
    const hexMesh = new THREE.InstancedMesh(hexGeo, hexMat, sectors.length);

    // Collecte des instances vivantes à placer
    const treeTransforms: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const waterTransforms: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const refugeTransforms: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
    const sanctuaryTransforms: THREE.Matrix4[] = [];
    const birdAgents: BirdAgent[] = [];
    const critterAgents: CritterAgent[] = [];

    sectors.forEach((sector, index) => {
      const normal = latLonToVector3(sector.lat, sector.lon, 1).normalize();
      const { u, v } = buildTangentFrame(normal);
      const elevationBoost =
        (sector.biome === 'highland' ? 0.014 : 0) + (sector.vitality / 100) * 0.016;
      const surfaceR = GLOBE_RADIUS + 0.012 + elevationBoost * 0.5;

      dummy.position.copy(normal).multiplyScalar(surfaceR);
      dummy.quaternion.setFromUnitVectors(UP, normal);
      dummy.scale.set(1, 1 + elevationBoost * 18, 1);
      dummy.updateMatrix();
      hexMesh.setMatrixAt(index, dummy.matrix);

      color.set(getSectorSurfaceColor(sector));
      hexMesh.setColorAt(index, color);

      const topR = surfaceR + 0.015 + elevationBoost * 0.35;

      // 2. Verdure minimaliste (petits arbres stylisés dès que la biosphère s'éveille)
      const treeCount =
        sector.vegetation_stage >= 3
          ? 6
          : sector.vegetation_stage === 2
          ? 4
          : sector.vegetation_stage === 1 || sector.biosphere >= 27
          ? 2
          : 0;

      for (let t = 0; t < treeCount; t++) {
        const angle = hash01(`${sector.id}:ta:${t}`) * Math.PI * 2;
        const dist = 0.02 + hash01(`${sector.id}:td:${t}`) * 0.052;
        const hScale = 0.65 + hash01(`${sector.id}:ts:${t}`) * 0.75;
        const pos = normal
          .clone()
          .multiplyScalar(topR + 0.018 * hScale)
          .addScaledVector(u, Math.cos(angle) * dist)
          .addScaledVector(v, Math.sin(angle) * dist);

        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(UP, normal);
        dummy.scale.set(hScale, hScale, hScale);
        dummy.updateMatrix();

        const treeColor = new THREE.Color(
          sector.biosphere >= 60 ? '#2fa86a' : sector.biosphere >= 40 ? '#4ea363' : '#749e5d'
        );
        treeTransforms.push({ matrix: dummy.matrix.clone(), color: treeColor });
      }

      // 3. Eaux qui reviennent (bassins & lacs turquoise sur les secteurs purifiés)
      const hasWater =
        sector.water_stage >= 1 ||
        (sector.biome === 'river_basin' && sector.purity >= 30) ||
        (sector.biome === 'coastal' && sector.purity >= 34);
      if (hasWater) {
        const wStage = Math.max(1, sector.water_stage);
        const wScale = 0.65 + wStage * 0.35;
        const angle = hash01(`${sector.id}:wa`) * Math.PI * 2;
        const dist = 0.022;
        const pos = normal
          .clone()
          .multiplyScalar(topR + 0.004)
          .addScaledVector(u, Math.cos(angle) * dist)
          .addScaledVector(v, Math.sin(angle) * dist);
        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(UP, normal);
        dummy.scale.set(wScale, 1, wScale * 0.85);
        dummy.updateMatrix();

        const waterCol = new THREE.Color(wStage >= 2 ? '#42c4de' : '#339bb5');
        waterTransforms.push({ matrix: dummy.matrix.clone(), color: waterCol });
      }

      // 4. Constructions minimalistes & lueurs de refuges
      const refugeCount =
        sector.refuge_stage >= 3
          ? 3
          : sector.refuge_stage === 2
          ? 2
          : sector.refuge_stage === 1 || sector.refuges >= 20
          ? 1
          : 0;
      for (let r = 0; r < refugeCount; r++) {
        const angle = hash01(`${sector.id}:ra:${r}`) * Math.PI * 2 + 1.4;
        const dist = 0.018 + r * 0.02;
        const scale = 0.85 + r * 0.2;
        const pos = normal
          .clone()
          .multiplyScalar(topR + 0.012 * scale)
          .addScaledVector(u, Math.cos(angle) * dist)
          .addScaledVector(v, Math.sin(angle) * dist);
        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(UP, normal);
        dummy.scale.set(scale, scale, scale);
        dummy.updateMatrix();

        refugeTransforms.push({
          matrix: dummy.matrix.clone(),
          color: new THREE.Color(sector.refuges >= 50 ? '#ffe08a' : '#e6b865'),
        });
      }

      // 5. Sanctuaires solaires en relief 3D
      if (sector.sanctuary_level > 0 || sector.energy >= 55) {
        const pos = normal.clone().multiplyScalar(topR + 0.045);
        dummy.position.copy(pos);
        dummy.quaternion.setFromUnitVectors(UP, normal);
        dummy.scale.set(1, 1.85, 1);
        dummy.updateMatrix();
        sanctuaryTransforms.push(dummy.matrix.clone());
      }

      // 6. Faune vivante : oiseaux en orbite basse + faune terrestre sur secteurs accueillants
      const birdCount =
        sector.wildlife_stage >= 3
          ? 4
          : sector.wildlife_stage === 2
          ? 3
          : sector.wildlife_stage === 1
          ? 2
          : sector.biosphere >= 36 && sector.purity >= 36
          ? 1
          : 0;

      for (let b = 0; b < birdCount; b++) {
        birdAgents.push({
          anchor: normal.clone(),
          tangentU: u,
          tangentV: v,
          orbitRadius: 0.045 + hash01(`${sector.id}:br:${b}`) * 0.055,
          altitude: topR + 0.065 + hash01(`${sector.id}:ba:${b}`) * 0.055,
          speed: 0.55 + hash01(`${sector.id}:bs:${b}`) * 0.45,
          phase: hash01(`${sector.id}:bp:${b}`) * Math.PI * 2,
          scale: 0.85 + hash01(`${sector.id}:bsc:${b}`) * 0.4,
        });
      }

      const critterCount =
        sector.wildlife_stage >= 2
          ? 2
          : sector.wildlife_stage === 1 || (sector.biosphere >= 42 && sector.purity >= 40)
          ? 1
          : 0;
      for (let c = 0; c < critterCount; c++) {
        critterAgents.push({
          anchor: normal.clone(),
          tangentU: u,
          tangentV: v,
          radius: 0.025 + hash01(`${sector.id}:cr:${c}`) * 0.032,
          speed: 0.22 + hash01(`${sector.id}:cs:${c}`) * 0.18,
          phase: hash01(`${sector.id}:cp:${c}`) * Math.PI * 2,
        });
      }

      // 7. Marqueur visuel fin d'aléa climatique actif
      if (sector.active_hazard) {
        const hzColor = HAZARD_META[sector.active_hazard].color;
        const hzGeo = new THREE.RingGeometry(0.098, 0.107, 6);
        const hzMat = new THREE.MeshBasicMaterial({
          color: hzColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
        });
        const hzMesh = new THREE.Mesh(hzGeo, hzMat);
        const hzPos = normal.clone().multiplyScalar(topR + 0.03);
        hzMesh.position.copy(hzPos);
        hzMesh.lookAt(hzPos.clone().multiplyScalar(2));
        group.add(hzMesh);
        hazardMeshesRef.current.push(hzMesh);
      }
    });

    hexMesh.instanceMatrix.needsUpdate = true;
    if (hexMesh.instanceColor) hexMesh.instanceColor.needsUpdate = true;
    hexMeshRef.current = hexMesh;
    group.add(hexMesh);

    // InstancedMesh : Verdure (arbres minimalistes)
    if (treeTransforms.length > 0) {
      const treeGeo = new THREE.ConeGeometry(0.015, 0.048, 5);
      const treeMat = new THREE.MeshStandardMaterial({
        roughness: 0.82,
        metalness: 0.02,
      });
      const treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, treeTransforms.length);
      treeTransforms.forEach((item, i) => {
        treeMesh.setMatrixAt(i, item.matrix);
        treeMesh.setColorAt(i, item.color);
      });
      treeMesh.instanceMatrix.needsUpdate = true;
      if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
      group.add(treeMesh);
    }

    // InstancedMesh : Retour des eaux (lacs / nappes turquoise)
    if (waterTransforms.length > 0) {
      const waterGeo = new THREE.CylinderGeometry(0.028, 0.031, 0.006, 7);
      const waterMat = new THREE.MeshStandardMaterial({
        roughness: 0.18,
        metalness: 0.35,
        emissive: new THREE.Color('#1a6f8a'),
        emissiveIntensity: 0.45,
      });
      const waterMesh = new THREE.InstancedMesh(waterGeo, waterMat, waterTransforms.length);
      waterTransforms.forEach((item, i) => {
        waterMesh.setMatrixAt(i, item.matrix);
        waterMesh.setColorAt(i, item.color);
      });
      waterMesh.instanceMatrix.needsUpdate = true;
      if (waterMesh.instanceColor) waterMesh.instanceColor.needsUpdate = true;
      group.add(waterMesh);
    }

    // InstancedMesh : Constructions minimalistes (dômes/refuges lumineux)
    if (refugeTransforms.length > 0) {
      const refGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.024, 6);
      const refMat = new THREE.MeshStandardMaterial({
        roughness: 0.35,
        metalness: 0.2,
        emissive: new THREE.Color('#f5be5b'),
        emissiveIntensity: 0.85,
      });
      const refMesh = new THREE.InstancedMesh(refGeo, refMat, refugeTransforms.length);
      refugeTransforms.forEach((item, i) => {
        refMesh.setMatrixAt(i, item.matrix);
        refMesh.setColorAt(i, item.color);
      });
      refMesh.instanceMatrix.needsUpdate = true;
      if (refMesh.instanceColor) refMesh.instanceColor.needsUpdate = true;
      group.add(refMesh);
    }

    // InstancedMesh : Sanctuaires solaires 3D
    if (sanctuaryTransforms.length > 0) {
      const sancGeo = new THREE.OctahedronGeometry(0.018, 0);
      const sancMat = new THREE.MeshStandardMaterial({
        color: '#88f2d4',
        emissive: new THREE.Color('#39c4a0'),
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.4,
      });
      const sancMesh = new THREE.InstancedMesh(sancGeo, sancMat, sanctuaryTransforms.length);
      sanctuaryTransforms.forEach((m, i) => sancMesh.setMatrixAt(i, m));
      sancMesh.instanceMatrix.needsUpdate = true;
      group.add(sancMesh);
    }

    // InstancedMesh : Oiseaux stylisés en vol
    if (birdAgents.length > 0) {
      const birdGeo = createBirdGeometry();
      const birdMat = new THREE.MeshBasicMaterial({
        color: '#f2f7f4',
        side: THREE.DoubleSide,
      });
      const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdAgents.length);
      birdMeshRef.current = birdMesh;
      birdAgentsRef.current = birdAgents;
      group.add(birdMesh);
    } else {
      birdMeshRef.current = null;
    }

    // InstancedMesh : Faune terrestre minimaliste
    if (critterAgents.length > 0) {
      const critterGeo = new THREE.SphereGeometry(0.008, 6, 6);
      const critterMat = new THREE.MeshStandardMaterial({
        color: '#ede3c7',
        emissive: new THREE.Color('#9c8b63'),
        emissiveIntensity: 0.35,
        roughness: 0.7,
      });
      const critterMesh = new THREE.InstancedMesh(critterGeo, critterMat, critterAgents.length);
      critterMeshRef.current = critterMesh;
      critterAgentsRef.current = critterAgents;
      group.add(critterMesh);
    } else {
      critterMeshRef.current = null;
    }
  }, [sectors]);

  // Synchronise l'anneau du secteur sélectionné
  useEffect(() => {
    const ring = selectionRingRef.current;
    if (!ring) return;
    if (!selectedSectorId) {
      ring.visible = false;
      return;
    }
    const idx = sectorIndexById.get(selectedSectorId);
    const sector = idx !== undefined ? sectors[idx] : null;
    if (!sector) {
      ring.visible = false;
      return;
    }
    const pos = latLonToVector3(sector.lat, sector.lon, GLOBE_RADIUS + 0.048);
    ring.position.copy(pos);
    ring.lookAt(pos.clone().multiplyScalar(2));
    ring.visible = true;
  }, [selectedSectorId, sectorIndexById, sectors]);

  // Synchronise la balise du Refuge d'attache
  useEffect(() => {
    const homeGroup = homeGroupRef.current;
    if (!homeGroup) return;
    if (!homeSectorId) {
      homeGroup.visible = false;
      return;
    }
    const idx = sectorIndexById.get(homeSectorId);
    const sector = idx !== undefined ? sectors[idx] : null;
    if (!sector) {
      homeGroup.visible = false;
      return;
    }
    const pos = latLonToVector3(sector.lat, sector.lon, GLOBE_RADIUS + 0.042);
    homeGroup.position.copy(pos);
    homeGroup.lookAt(pos.clone().multiplyScalar(2));
    homeGroup.visible = true;
  }, [homeSectorId, sectorIndexById, sectors]);

  // Fly-to demandé depuis l'extérieur (ex: clic dans le Journal ou sur "Mon refuge")
  useEffect(() => {
    if (!focusRequest) return;
    const idx = sectorIndexById.get(focusRequest.sectorId);
    const sector = idx !== undefined ? sectors[idx] : null;
    if (sector) {
      if (controlsRef.current) controlsRef.current.autoRotate = false;
      flyToSector(sector, 2.95);
    }
  }, [focusRequest, sectorIndexById, sectors]);

  const handleZoomStep = (factor: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    controls.autoRotate = false;
    flyTargetRef.current.active = false;
    const dist = camera.position.length();
    const nextDist = Math.max(2.68, Math.min(7.2, dist * factor));
    camera.position.setLength(nextDist);
  };

  const handleResetView = () => {
    const controls = controlsRef.current;
    if (controls) controls.autoRotate = true;
    flyTargetRef.current = {
      targetPos: new THREE.Vector3(0.6, 1.45, 5.15),
      active: true,
    };
  };

  const handleFocusHome = () => {
    if (!homeSectorId) return;
    const idx = sectorIndexById.get(homeSectorId);
    const sector = idx !== undefined ? sectors[idx] : null;
    if (!sector) return;
    if (controlsRef.current) controlsRef.current.autoRotate = false;
    flyToSector(sector, 2.95);
    onSelectSector(sector);
  };

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      {webglError ? (
        <div className="flex h-full items-center justify-center p-6 text-center">
          <div className="atlas-panel-solid max-w-sm rounded-2xl p-6">
            <p className="font-display text-lg text-[#edf3ee]">Globe 3D indisponible</p>
            <p className="mt-2 text-xs text-[#9eb5ae]">{webglError}</p>
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          id="terrapulse-globe-3d"
          className="h-full w-full touch-none"
          aria-label="Globe terrestre 3D interactif TerraPulse"
        />
      )}

      {/* Indication subtile en haut au centre de la zone visible */}
      <div
        className={`pointer-events-none absolute top-3 z-10 hidden -translate-x-1/2 transition-[left] duration-200 md:block ${
          drawerOpen ? 'left-[calc(50%-195px)]' : 'left-1/2'
        }`}
      >
        <div className="atlas-panel flex items-center gap-3 rounded-full px-3.5 py-1 text-[11px] text-[#b9cdc6]">
          <span>Glissez pour tourner · Zoomez pour observer la vie</span>
          {activeHazardsCount > 0 && (
            <>
              <span className="h-3 w-px bg-white/15" />
              <span className="inline-flex items-center gap-1 text-[#f09d78]">
                <AlertTriangle className="h-3 w-3" />
                {activeHazardsCount} aléa{activeHazardsCount > 1 ? 's' : ''} actif
                {activeHazardsCount > 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Info-bulle au survol d'un hexagone */}
      {hovered && (
        <div
          className="atlas-panel-solid pointer-events-none fixed z-30 min-w-[205px] rounded-xl px-3.5 py-2.5 shadow-2xl"
          style={{
            left: Math.min(window.innerWidth - 230, hovered.x + 14),
            top: Math.max(14, hovered.y - 84),
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono-num text-xs font-semibold text-[#edf3ee]">
              {hovered.sector.id} · {BIOME_LABELS[hovered.sector.biome]}
            </span>
            {hovered.sector.id === homeSectorId && (
              <span className="rounded bg-[#f3cf7a]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#f3cf7a]">
                Refuge
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center justify-between gap-4 text-xs">
            <span className="text-[#9eb5ae]">{getSectorStatusLabel(hovered.sector)}</span>
            <span className="font-mono-num font-semibold text-[#edf3ee]">
              {hovered.sector.vitality.toFixed(1)} %
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2.5 text-[10px] text-[#9eb5ae]">
            <span className="inline-flex items-center gap-1">
              <Trees className="h-3 w-3 text-[#4bb383]" />
              {hovered.sector.vegetation_stage}/3
            </span>
            <span className="inline-flex items-center gap-1">
              <Droplets className="h-3 w-3 text-[#4cc0db]" />
              {hovered.sector.water_stage}/3
            </span>
            <span className="inline-flex items-center gap-1">
              <Bird className="h-3 w-3 text-[#e8efe9]" />
              {hovered.sector.wildlife_stage}/3
            </span>
          </div>
          {hovered.sector.active_hazard && (
            <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-[#f09d78]">
              <AlertTriangle className="h-3 w-3" />
              {HAZARD_META[hovered.sector.active_hazard].label}
            </div>
          )}
        </div>
      )}

      {/* Légende de la renaissance planétaire */}
      <div className="atlas-panel absolute bottom-4 left-4 z-10 hidden items-center gap-3 rounded-xl px-3.5 py-2 sm:flex">
        <span className="text-[11px] font-medium tracking-wide text-[#9eb5ae] uppercase">
          Sol
        </span>
        <div className="flex items-center gap-2.5">
          {SECTOR_LEGEND.map((item) => (
            <div key={item.label} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-[11px] text-[#cddad4]">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Contrôles caméra 3D */}
      <div
        className={`atlas-panel absolute bottom-4 z-10 flex flex-col gap-1 rounded-xl p-1.5 transition-[right] duration-200 ${
          drawerOpen ? 'right-[406px]' : 'right-4'
        }`}
      >
        <button
          id="globe-zoom-in"
          type="button"
          onClick={() => handleZoomStep(0.78)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#d8e5df] transition hover:bg-white/10"
          title="Zoomer vers la surface"
          aria-label="Zoomer vers la surface"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          id="globe-zoom-out"
          type="button"
          onClick={() => handleZoomStep(1.25)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#d8e5df] transition hover:bg-white/10"
          title="Dézoomer"
          aria-label="Dézoomer"
        >
          <Minus className="h-4 w-4" />
        </button>
        {homeSectorId && (
          <button
            id="globe-focus-home"
            type="button"
            onClick={handleFocusHome}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#f3cf7a] transition hover:bg-[#f3cf7a]/15"
            title="Voler vers mon refuge d’attache"
            aria-label="Voler vers mon refuge d’attache"
          >
            <Home className="h-4 w-4" />
          </button>
        )}
        <button
          id="globe-zoom-reset"
          type="button"
          onClick={handleResetView}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9eb5ae] transition hover:bg-white/10 hover:text-white"
          title="Vue orbitale globale"
          aria-label="Vue orbitale globale"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
