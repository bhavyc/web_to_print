/**
 * Bespoke vector die-line & physical specimen illustrations for the 6 print divisions.
 * Gives the storefront and division hub tactile industrial authenticity.
 */
export function DivisionArtwork({
  slug,
  accentColor = "#245C43",
}: {
  slug: string;
  accentColor?: string;
}) {
  switch (slug) {
    case "labels-stickers":
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Kiss-cut backing sheet */}
          <rect
            x="24"
            y="14"
            width="192"
            height="102"
            rx="12"
            fill="#FAF8F4"
            stroke="#D6CFC2"
            strokeWidth="1.2"
          />
          {/* Die-cut peel sticker contour */}
          <rect
            x="40"
            y="26"
            width="160"
            height="78"
            rx="16"
            fill="#FFFFFF"
            stroke={accentColor}
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          {/* Peel corner */}
          <path d="M180 26 L200 46 L180 46 Z" fill="#E8E1D5" />
          <rect x="56" y="42" width="66" height="9" rx="2" fill="#111315" />
          <rect x="56" y="57" width="110" height="5" rx="2" fill={accentColor} opacity="0.85" />
          <rect x="56" y="68" width="84" height="4" rx="2" fill="#9E998E" />
          <circle cx="170" cy="76" r="13" fill={accentColor} opacity="0.16" />
          <circle cx="170" cy="76" r="6" fill={accentColor} />
        </svg>
      );

    case "race-event-numbers":
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Tyvek Bib */}
          <rect
            x="28"
            y="12"
            width="184"
            height="106"
            rx="4"
            fill="#FFFFFF"
            stroke="#CFC8BB"
            strokeWidth="1.2"
          />
          {/* Top sponsor stripe */}
          <rect x="28" y="12" width="184" height="20" rx="2" fill="#111315" />
          <rect x="44" y="19" width="70" height="5" rx="1.5" fill="#C07A38" />
          {/* 4 corner pin eyelets */}
          {[
            [38, 22],
            [202, 22],
            [38, 108],
            [202, 108],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="3.5"
              fill="#F2EDE4"
              stroke="#8E8980"
              strokeWidth="1"
            />
          ))}
          {/* Bold bib number */}
          <text
            x="120"
            y="78"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="800"
            fontSize="38"
            fill="#111315"
            letterSpacing="-2"
          >
            1042
          </text>
          {/* Athlete name + category */}
          <rect x="48" y="92" width="82" height="6" rx="1.5" fill={accentColor} />
          <rect x="148" y="92" width="44" height="6" rx="1.5" fill="#C07A38" />
        </svg>
      );

    case "mtb-boards":
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Sculpted Enduro Plate silhouette */}
          <path
            d="M46 18 Q120 10 194 18 L206 58 Q196 108 120 118 Q44 108 34 58 Z"
            fill="#14171A"
            stroke="#343A40"
            strokeWidth="1.5"
          />
          {/* 3x Zip-tie punch slots */}
          {[68, 120, 172].map((x, idx) => (
            <rect
              key={idx}
              x={x - 10}
              y="22"
              width="20"
              height="6"
              rx="3"
              fill="#F2EDE4"
              opacity="0.88"
            />
          ))}
          <text
            x="120"
            y="77"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="800"
            fontSize="38"
            fill="#FAF8F4"
          >
            217
          </text>
          <rect x="76" y="90" width="88" height="5" rx="2" fill="#C07A38" />
        </svg>
      );

    case "stamps":
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Paper impression card */}
          <rect
            x="30"
            y="18"
            width="180"
            height="94"
            rx="6"
            fill="#FAF8F4"
            stroke="#D6CFC2"
            strokeWidth="1.2"
          />
          {/* Double-bordered vulcanised ink stamp hit */}
          <rect
            x="48"
            y="32"
            width="144"
            height="66"
            rx="4"
            fill="none"
            stroke="#245C43"
            strokeWidth="2.5"
          />
          <rect
            x="54"
            y="38"
            width="132"
            height="54"
            rx="2"
            fill="none"
            stroke="#245C43"
            strokeWidth="1"
            strokeDasharray="3 2"
          />
          <text
            x="120"
            y="63"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="800"
            fontSize="14"
            fill="#245C43"
            letterSpacing="1.5"
          >
            QC VERIFIED
          </text>
          <text
            x="120"
            y="79"
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="9"
            fill="#245C43"
            opacity="0.8"
          >
            600 DPI · BAY 04
          </text>
        </svg>
      );

    case "trophies":
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Acrylic monolith */}
          <rect
            x="76"
            y="14"
            width="88"
            height="84"
            rx="5"
            fill="#1A1D21"
            stroke="#C07A38"
            strokeWidth="1.4"
          />
          {/* Walnut base */}
          <rect x="60" y="96" width="120" height="20" rx="3" fill="#6F472B" />
          <rect x="60" y="96" width="120" height="4" fill="#8C5E3C" />
          {/* Laser-etched typography */}
          <text
            x="120"
            y="43"
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="8"
            fill="#C07A38"
            letterSpacing="1.8"
          >
            NATIONALS
          </text>
          <text
            x="120"
            y="66"
            textAnchor="middle"
            fontFamily="sans-serif"
            fontWeight="800"
            fontSize="20"
            fill="#FAF8F4"
          >
            1ST
          </text>
          <rect x="92" y="76" width="56" height="4" rx="1.5" fill="#D8E2DC" opacity="0.7" />
        </svg>
      );

    default:
      // laser-cut-work
      return (
        <svg viewBox="0 0 240 130" className="h-full w-full" aria-hidden="true">
          {/* Anodised plate */}
          <rect
            x="28"
            y="20"
            width="184"
            height="90"
            rx="6"
            fill="#22282E"
            stroke="#47525C"
            strokeWidth="1.4"
          />
          {/* 4 corner mounting bores */}
          {[
            [40, 32],
            [200, 32],
            [40, 98],
            [200, 98],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="4"
              fill="#F2EDE4"
              stroke="#68737E"
              strokeWidth="1"
            />
          ))}
          {/* Laser kerf vector path */}
          <rect
            x="58"
            y="42"
            width="124"
            height="46"
            rx="3"
            fill="none"
            stroke="#C07A38"
            strokeWidth="1.2"
            strokeDasharray="5 3"
          />
          <text
            x="120"
            y="64"
            textAnchor="middle"
            fontFamily="monospace"
            fontWeight="700"
            fontSize="14"
            fill="#FAF8F4"
          >
            CNC-04 · 1.5MM
          </text>
          <text
            x="120"
            y="78"
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="8.5"
            fill="#74C69D"
          >
            ±0.1MM LASER KERF
          </text>
        </svg>
      );
  }
}
