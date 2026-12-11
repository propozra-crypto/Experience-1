import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TankDef, TankModel, buildTank } from '../game/tanks';

interface Props {
  def: TankDef;
  color?: string;
  className?: string;
  mono?: boolean;
  autoRotate?: boolean;
  fixed?: { az: number; el: number; dist?: number };
  onInfo?: (info: { tris: number }) => void;
}

export function TankViewer({ def, color, className, mono, autoRotate = true, fixed, onInfo }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ setModel: (d: TankDef, c?: string) => void } | null>(null);
  const infoRef = useRef(onInfo);
  infoRef.current = onInfo;

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!fixed });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
    sun.position.set(8, 12, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0004;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight('#bcd0ff', '#4a4034', 0.5));

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 64),
      new THREE.MeshStandardMaterial({ color: mono ? '#d9d9d9' : '#4b4a40', roughness: 1 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.1, 6.2, 64),
      new THREE.MeshBasicMaterial({ color: mono ? '#111' : '#d0b050', transparent: true, opacity: 0.6 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    const st = { az: fixed?.az ?? 0.7, el: fixed?.el ?? 0.22, dist: fixed?.dist ?? 16, drag: false, lx: 0, ly: 0, idle: 0, target: new THREE.Vector3(0, 1.2, 0) };
    let model: TankModel | null = null;
    let wheelV = 0;

    const setModel = (d: TankDef, c?: string) => {
      if (model) {
        scene.remove(model.root);
        model.dispose();
      }
      model = buildTank(d, c, (tris) => infoRef.current?.({ tris }));
      scene.add(model.root);
      model.turret.rotation.y = 0;
      const L = Math.max(model.dims.L, model.dims.W * 1.4);
      st.dist = fixed?.dist ?? Math.max(11, L * 1.55);
      st.target.set(0, model.dims.H * 0.42, 0);
      infoRef.current?.({ tris: model.tris });
    };
    api.current = { setModel };
    setModel(def, color);

    const resize = () => {
      const w = el.clientWidth || 300, h = el.clientHeight || 300;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const dom = renderer.domElement;
    const down = (e: PointerEvent) => { st.drag = true; st.lx = e.clientX; st.ly = e.clientY; dom.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!st.drag) return;
      st.az -= (e.clientX - st.lx) * 0.009;
      st.el = Math.max(-0.05, Math.min(1.2, st.el + (e.clientY - st.ly) * 0.006));
      st.lx = e.clientX; st.ly = e.clientY; st.idle = 0;
    };
    const up = () => { st.drag = false; };
    const wheel = (e: WheelEvent) => { st.dist = Math.max(7, Math.min(40, st.dist + e.deltaY * 0.01)); };
    if (!fixed) {
      dom.addEventListener('pointerdown', down);
      dom.addEventListener('pointermove', move);
      dom.addEventListener('pointerup', up);
      dom.addEventListener('pointercancel', up);
      dom.addEventListener('wheel', wheel, { passive: true });
    }

    let raf = 0;
    let last = performance.now();
    let frames = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (t - last) / 1000));
      last = t;
      if (!st.drag && autoRotate && !fixed) st.az += dt * 0.35;
      if (model) {
        wheelV += (0.0 - wheelV) * dt;
        model.step(dt, wheelV, wheelV);
      }
      camera.position.set(
        st.target.x + Math.sin(st.az) * Math.cos(st.el) * st.dist,
        st.target.y + Math.sin(st.el) * st.dist,
        st.target.z + Math.cos(st.az) * Math.cos(st.el) * st.dist,
      );
      camera.lookAt(st.target);
      renderer.render(scene, camera);
      if (++frames === 3) (window as unknown as { __ready?: boolean }).__ready = true;
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (model) model.dispose();
      pm.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.setModel(def, color);
  }, [def, color]);

  return <div ref={host} className={className} style={mono ? { filter: 'grayscale(1) contrast(1.35)' } : undefined} />;
}
