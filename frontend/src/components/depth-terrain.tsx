import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type Props = {
  depthUrl: string;
  imageData: string;
  exaggeration: number;
  wireframe: boolean;
  autoRotate: boolean;
};

const WORLD_WIDTH = 10;
const MAX_HEIGHT = 1.6;

function blur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        sum += src[y * w + xx];
      }
      tmp[y * w + x] = sum / (2 * r + 1);
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        sum += tmp[yy * w + x];
      }
      out[y * w + x] = sum / (2 * r + 1);
    }
  }
  return out;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = url;
  });
}

export function DepthTerrain({ depthUrl, imageData, exaggeration, wireframe, autoRotate }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const latest = useRef({ exaggeration, wireframe, autoRotate });
  latest.current = { exaggeration, wireframe, autoRotate };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      try {
        const depthImg = await loadImage(depthUrl);
        if (disposed) return;

        const cols = 192;
        const aspect = depthImg.height / depthImg.width;
        const rows = Math.min(256, Math.max(48, Math.round(cols * aspect)));

        const canvas = document.createElement("canvas");
        canvas.width = cols;
        canvas.height = rows;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(depthImg, 0, 0, cols, rows);
        const pixels = ctx.getImageData(0, 0, cols, rows).data;

        let heights = new Float32Array(cols * rows);
        for (let i = 0; i < heights.length; i++) heights[i] = pixels[i * 4] / 255;

        // Heavy smoothing removes the crumpled-paper spikes
        for (let pass = 0; pass < 3; pass++) heights = blur(heights, cols, rows, 2);

        let min = Infinity;
        let max = -Infinity;
        for (const v of heights) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
        const range = max - min || 1;
        for (let i = 0; i < heights.length; i++) {
          heights[i] = Math.pow((heights[i] - min) / range, 0.9);
        }

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#10282a");

        const width = container.clientWidth || 600;
        const height = container.clientHeight || 520;
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
        const dist = WORLD_WIDTH * 0.9;
        camera.position.set(0, dist * 0.55, dist * 0.8);

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        container.appendChild(renderer.domElement);

        const geometry = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_WIDTH * aspect, cols - 1, rows - 1);
        geometry.rotateX(-Math.PI / 2);
        const pos = geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) pos.setY(i, heights[i] * MAX_HEIGHT);
        pos.needsUpdate = true;
        geometry.computeVertexNormals();

        const texture = new THREE.TextureLoader().load(imageData);
        texture.colorSpace = THREE.SRGBColorSpace;

        const material = new THREE.MeshLambertMaterial({
          map: texture,
          wireframe: latest.current.wireframe,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.scale.y = latest.current.exaggeration;
        scene.add(mesh);
        meshRef.current = mesh;

        scene.add(new THREE.AmbientLight(0xffffff, 1.0));
        const sun = new THREE.DirectionalLight(0xffffff, 1.1);
        sun.position.set(6, 10, 5);
        scene.add(sun);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.maxPolarAngle = Math.PI / 2.05;
        controls.autoRotate = latest.current.autoRotate;
        controls.autoRotateSpeed = 1.2;
        controlsRef.current = controls;

        let frame = 0;
        const animate = () => {
          frame = requestAnimationFrame(animate);
          controls.update();
          renderer.render(scene, camera);
        };
        animate();

        const observer = new ResizeObserver(() => {
          const w = container.clientWidth;
          const h = container.clientHeight;
          if (!w || !h) return;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        });
        observer.observe(container);

        cleanup = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          controls.dispose();
          geometry.dispose();
          material.dispose();
          texture.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
          meshRef.current = null;
          controlsRef.current = null;
        };
      } catch (error) {
        console.error("3D terrain:", error);
      }
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [depthUrl, imageData]);

  useEffect(() => {
    if (meshRef.current) meshRef.current.scale.y = exaggeration;
  }, [exaggeration]);

  useEffect(() => {
    if (meshRef.current) {
      (meshRef.current.material as THREE.MeshLambertMaterial).wireframe = wireframe;
    }
  }, [wireframe]);

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  return <div ref={containerRef} className="h-full w-full" />;
}
