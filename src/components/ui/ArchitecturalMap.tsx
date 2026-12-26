"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import { ExternalLink, LocateFixed, MapPin, Minus, Plus } from "lucide-react";

const KROM_COORDS: [number, number] = [41.300742, 69.277514];
const DEFAULT_ZOOM = 16;

interface ArchitecturalMapProps {
  className?: string;
}

export function ArchitecturalMap({ className }: ArchitecturalMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    let cancelled = false;

    const init = async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current) return;

      // Если после StrictMode остался экземпляр, очищаем
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const map = L.map(containerRef.current, {
        center: KROM_COORDS,
        zoom: DEFAULT_ZOOM,
        zoomControl: false,
        scrollWheelZoom: false,
        attributionControl: true,
        minZoom: 12,
        maxZoom: 19,
      });

      // Тёмные тайлы CARTO Dark Matter в стиле обсидиан/графит
      L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          attribution: "&copy; OpenStreetMap &copy; CARTO",
          subdomains: "abcd",
          maxZoom: 19,
        }
      ).addTo(map);

      // Кастомный пульсирующий латунный маркер KROM
      const markerIcon = L.divIcon({
        className: "krom-custom-div-icon",
        html: `
          <div class="krom-marker-pin">
            <span class="krom-marker-pulse"></span>
            <span class="krom-marker-dot"></span>
            <div class="krom-marker-label">
              <span class="krom-marker-label-title">KROM CLUB</span>
              <span class="krom-marker-label-sub">ШЕВЧЕНКО, 24</span>
            </div>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
        popupAnchor: [0, -18],
      });

      const marker = L.marker(KROM_COORDS, { icon: markerIcon }).addTo(map);
      marker.bindPopup(
        `
          <div style="min-width:190px">
            <div style="font-family:var(--font-mono);font-size:9px;letter-spacing:0.18em;color:#C9A96E;text-transform:uppercase;margin-bottom:4px">
              ТАШКЕНТ · МИРАБАД
            </div>
            <div style="font-family:var(--font-serif);font-size:20px;line-height:1.1;color:#F3EFE6;margin-bottom:6px">
              KROM Barbershop
            </div>
            <div style="font-size:12px;color:#9A968E;margin-bottom:3px">
              ул. Тараса Шевченко, 24
            </div>
            <div style="font-family:var(--font-mono);font-size:10px;color:#C9A96E;margin-bottom:10px">
              Ежедневно, 10:00 — 22:00
            </div>
            <a
              href="https://yandex.uz/maps/?text=Ташкент,+улица+Тараса+Шевченко,+24"
              target="_blank"
              rel="noopener noreferrer"
              style="display:inline-block;border:1px solid rgba(201,169,110,0.6);padding:5px 10px;font-family:var(--font-mono);font-size:9px;letter-spacing:0.16em;text-transform:uppercase;color:#F3EFE6;text-decoration:none"
            >
              Открыть маршрут →
            </a>
          </div>
        `,
        { closeButton: true }
      );

      mapRef.current = map;

      // Корректный пересчёт размера после анимаций/рендера шрифтов
      setTimeout(() => {
        if (!cancelled) map.invalidateSize();
      }, 250);
    };

    init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleCenter = () => {
    mapRef.current?.flyTo(KROM_COORDS, DEFAULT_ZOOM, { duration: 0.7 });
  };

  return (
    <div
      className={`krom-map relative overflow-hidden border border-white/[0.12] bg-[#09090B] ${className ?? "h-[380px] sm:h-[440px]"}`}
    >
      {/* Интерактивный холст реальной карты */}
      <div
        ref={containerRef}
        className="h-full w-full min-h-[360px]"
        aria-label="Интерактивная карта KROM Barbershop в Ташкенте"
      />

      {/* Мягкое виньетирование по краям под стиль сайта */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[400]"
        style={{
          boxShadow: "inset 0 0 65px rgba(9,9,11,0.72)",
        }}
      />

      {/* Верхняя левая плашка-индекс */}
      <div className="pointer-events-none absolute top-4 left-4 z-[500] border border-white/15 bg-[#09090B]/85 backdrop-blur-md px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-[#F3EFE6]/90">
        <span className="text-[#C9A96E] mr-2">●</span>
        м. Минг Урик · Ойбек (5 мин)
      </div>

      {/* Кастомные кнопки управления картой */}
      <div className="absolute top-4 right-4 z-[500] flex flex-col border border-white/15 bg-[#09090B]/88 backdrop-blur-md divide-y divide-white/10">
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Приблизить карту"
          className="flex h-9 w-9 items-center justify-center text-[#F3EFE6] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Отдалить карту"
          className="flex h-9 w-9 items-center justify-center text-[#F3EFE6] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleCenter}
          aria-label="Вернуть камеру к KROM Barbershop"
          className="flex h-9 w-9 items-center justify-center text-[#C9A96E] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Нижняя панель поверх карты */}
      <div className="absolute bottom-8 sm:bottom-4 left-4 right-4 z-[500] flex flex-wrap items-center justify-between gap-3 bg-[#09090B]/90 backdrop-blur-md border border-white/12 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs text-[#F3EFE6]">
          <MapPin className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" strokeWidth={1.7} />
          <span className="font-mono text-[11px] tracking-[0.04em]">
            41.300742, 69.277514 · Вход со двора
          </span>
        </div>

        <div className="flex items-center gap-4">
          <a
            href="https://yandex.uz/maps/?text=Ташкент,+улица+Тараса+Шевченко,+24"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
          >
            <span>Яндекс Карты</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://www.google.com/maps/search/?api=1&query=41.300742,69.277514"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F3EFE6]/75 hover:text-[#F3EFE6] transition-colors"
          >
            <span>Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
