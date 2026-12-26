"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

// Тёмный жидкий обсидиан / дымчатый хром с тонким латунным бликом (#C9A96E)
const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uScroll;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    vec2 mouseOffset = (uMouse - 0.5) * vec2(aspect, 1.0);
    float distMouse = length(p - mouseOffset);
    float mouseInfluence = exp(-distMouse * 2.6) * 0.45;

    float t = uTime * 0.14;
    vec2 q = vec2(
      fbm(p * 1.45 + vec2(t, -t * 0.6) + mouseInfluence),
      fbm(p * 1.45 + vec2(-t * 0.7, t * 0.8) + vec2(5.2, 1.3))
    );

    float f = fbm(p * 1.85 + 2.1 * q + vec2(uScroll * 0.35, t * 0.5));
    float ridge = pow(clamp(1.0 - abs(f * 2.0 - 1.0), 0.0, 1.0), 3.4);

    vec3 obsidian = vec3(0.035, 0.035, 0.043);
    vec3 graphite = vec3(0.095, 0.092, 0.105);
    vec3 chrome = vec3(0.24, 0.23, 0.25);
    vec3 brass = vec3(0.788, 0.663, 0.431);

    vec3 col = mix(obsidian, graphite, smoothstep(0.18, 0.78, f));
    col = mix(col, chrome, smoothstep(0.55, 0.96, ridge) * 0.42);

    // Тёплый латунный отблеск на гребнях волн и в зоне курсора
    float brassMask = smoothstep(0.68, 0.98, ridge) * (0.28 + mouseInfluence * 1.15);
    col += brass * brassMask * 0.55;

    // Мягкий радиальный свет в верхней правой зоне
    float lightGlow = exp(-length(p - vec2(0.45, 0.25)) * 1.55);
    col += brass * lightGlow * 0.065;

    // Виньетирование по краям для читаемости типографики
    float vig = smoothstep(1.38, 0.28, length(p));
    col *= mix(0.45, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function HeroShaderCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFallback(true);
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uResolution: {
        value: new THREE.Vector2(container.clientWidth, container.clientHeight),
      },
      uMouse: { value: new THREE.Vector2(0.55, 0.48) },
      uScroll: { value: 0 },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const targetMouse = new THREE.Vector2(0.55, 0.48);
    let isVisible = true;
    let frameId = 0;

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      uniforms.uResolution.value.set(w, h);
    };

    const handleMouseMove = (e: MouseEvent) => {
      targetMouse.x = e.clientX / Math.max(window.innerWidth, 1);
      targetMouse.y = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
    };

    const handleScroll = () => {
      uniforms.uScroll.value = Math.min(window.scrollY / 900, 2.0);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    observer.observe(container);

    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });

    const clock = new THREE.Clock();

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      if (!isVisible || !renderer) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      if (!prefersReducedMotion) {
        uniforms.uTime.value += delta;
      }
      uniforms.uMouse.value.lerp(targetMouse, 0.045);
      renderer.render(scene, camera);
    };

    renderer.render(scene, camera);
    if (!prefersReducedMotion) {
      animate();
    }

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("scroll", handleScroll);
      geometry.dispose();
      material.dispose();
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, []);

  if (fallback) {
    return (
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 55% at 72% 28%, rgba(201,169,110,0.14), transparent 60%), radial-gradient(ellipse 65% 60% at 20% 80%, rgba(255,255,255,0.05), transparent 65%), #09090B",
        }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    />
  );
}
