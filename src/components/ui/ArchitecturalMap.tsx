import { ExternalLink, MapPin } from "lucide-react";

interface ArchitecturalMapProps {
  className?: string;
}

export function ArchitecturalMap({ className }: ArchitecturalMapProps) {
  return (
    <div
      className={`relative overflow-hidden border border-white/[0.1] bg-[#0D0D10] ${className ?? "h-[380px] sm:h-[440px]"}`}
    >
      {/* Тёмная архитектурная векторная схема Столешникова переулка */}
      <svg
        viewBox="0 0 800 500"
        className="h-full w-full object-cover"
        aria-label="Схема расположения KROM Barbershop в Столешниковом переулке"
        role="img"
      >
        <defs>
          <pattern
            id="krom-grid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke="rgba(243,239,230,0.035)"
              strokeWidth="1"
            />
          </pattern>
          <radialGradient id="krom-pin-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(201,169,110,0.42)" />
            <stop offset="100%" stopColor="rgba(201,169,110,0)" />
          </radialGradient>
        </defs>

        <rect width="800" height="500" fill="#0D0D10" />
        <rect width="800" height="500" fill="url(#krom-grid)" />

        {/* Кварталы */}
        <g fill="#15151A" stroke="rgba(243,239,230,0.07)" strokeWidth="1">
          <rect x="40" y="30" width="160" height="120" />
          <rect x="250" y="30" width="210" height="120" />
          <rect x="510" y="30" width="240" height="120" />
          <rect x="40" y="210" width="180" height="110" />
          <rect x="280" y="205" width="180" height="115" fill="#1A1A20" />
          <rect x="510" y="205" width="240" height="115" />
          <rect x="40" y="365" width="220" height="105" />
          <rect x="310" y="365" width="180" height="105" />
          <rect x="540" y="365" width="210" height="105" />
        </g>

        {/* Главные улицы */}
        <g stroke="rgba(243,239,230,0.14)" strokeWidth="1.2" fill="none">
          <line x1="0" y1="180" x2="800" y2="180" />
          <line x1="0" y1="342" x2="800" y2="342" />
          <line x1="225" y1="0" x2="225" y2="500" />
          <line x1="485" y1="0" x2="485" y2="500" />
        </g>

        {/* Выделенный Столешников переулок */}
        <line
          x1="0"
          y1="180"
          x2="800"
          y2="180"
          stroke="rgba(201,169,110,0.45)"
          strokeWidth="3"
        />

        {/* Подписи улиц */}
        <g
          fill="rgba(243,239,230,0.45)"
          fontFamily="monospace"
          fontSize="11"
          letterSpacing="2"
        >
          <text x="58" y="170">
            СТОЛЕШНИКОВ ПЕРЕУЛОК
          </text>
          <text x="58" y="332">
            КУЗНЕЦКИЙ МОСТ
          </text>
          <text x="236" y="455" transform="rotate(-90 236 455)">
            УЛ. ПЕТРОВКА
          </text>
          <text x="498" y="455" transform="rotate(-90 498 455)">
            Б. ДМИТРОВКА
          </text>
        </g>

        {/* Метки метро */}
        <g fontFamily="monospace" fontSize="10" fill="rgba(243,239,230,0.55)">
          <circle cx="140" cy="342" r="5" fill="#09090B" stroke="#C9A96E" strokeWidth="1.5" />
          <text x="152" y="358">M · Театральная (5 мин)</text>
          <circle cx="620" cy="342" r="5" fill="#09090B" stroke="#C9A96E" strokeWidth="1.5" />
          <text x="540" y="358">M · Кузнецкий Мост</text>
        </g>

        {/* Свечение и маркер KROM */}
        <circle cx="370" cy="212" r="68" fill="url(#krom-pin-glow)" />
        <circle
          cx="370"
          cy="212"
          r="26"
          fill="none"
          stroke="rgba(201,169,110,0.35)"
          strokeDasharray="3 4"
        />
        <circle cx="370" cy="212" r="8" fill="#C9A96E" />
        <circle cx="370" cy="212" r="3" fill="#09090B" />

        <g transform="translate(388, 198)">
          <rect
            x="0"
            y="0"
            width="134"
            height="42"
            fill="#09090B"
            stroke="rgba(201,169,110,0.65)"
            strokeWidth="1"
          />
          <text
            x="12"
            y="18"
            fill="#F3EFE6"
            fontFamily="serif"
            fontSize="14"
            letterSpacing="2"
          >
            KROM CLUB
          </text>
          <text
            x="12"
            y="33"
            fill="#C9A96E"
            fontFamily="monospace"
            fontSize="9"
            letterSpacing="1"
          >
            ДОМ 14, СТР. 2
          </text>
        </g>
      </svg>

      {/* Нижняя панель действий поверх карты */}
      <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-3 bg-[#09090B]/90 backdrop-blur-md border border-white/10 px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs text-[#F3EFE6]">
          <MapPin className="w-3.5 h-3.5 text-[#C9A96E]" strokeWidth={1.7} />
          <span className="font-mono tracking-[0.06em]">
            55.762381, 37.614902 · Вход во двор
          </span>
        </div>
        <a
          href="https://yandex.ru/maps/?text=Москва,+Столешников+переулок,+14+стр+2"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
        >
          <span>Построить маршрут</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
