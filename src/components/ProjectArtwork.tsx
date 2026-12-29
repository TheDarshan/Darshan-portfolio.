import type { ProjectItem } from '../data/projects';

interface ProjectArtworkProps {
  kind: ProjectItem['artworkKind'];
  accent: string;
}

export function ProjectArtwork({ kind, accent }: ProjectArtworkProps) {
  if (kind === 'gym') {
    return (
      <svg
        className="editorial-svg"
        viewBox="0 0 640 420"
        role="img"
        aria-labelledby="svg-gym-title svg-gym-desc"
      >
        <title id="svg-gym-title">Gym Management System editorial schematic</title>
        <desc id="svg-gym-desc">
          Minimalist geometric illustration showing horizontal ledger lines transforming into a
          structured digital grid with a lime-accented transition arrow.
        </desc>
        <rect width="640" height="420" fill="#0d0d0f" />
        <g stroke="#2d2d35" strokeWidth="1">
          <line x1="48" y1="84" x2="276" y2="84" />
          <line x1="48" y1="126" x2="276" y2="126" />
          <line x1="48" y1="168" x2="276" y2="168" />
          <line x1="48" y1="210" x2="276" y2="210" />
          <line x1="48" y1="252" x2="276" y2="252" />
          <line x1="48" y1="294" x2="276" y2="294" />
          <line x1="48" y1="336" x2="276" y2="336" />
          <line x1="92" y1="60" x2="92" y2="360" stroke="#423038" />
        </g>
        <g className="svg-shift">
          <line x1="296" y1="210" x2="342" y2="210" stroke={accent} strokeWidth="2.25" />
          <polyline
            points="330,198 344,210 330,222"
            fill="none"
            stroke={accent}
            strokeWidth="2.25"
            strokeLinecap="square"
          />
        </g>
        <g stroke="#32323a" strokeWidth="1.25" fill="none">
          <rect x="364" y="84" width="228" height="252" />
          <line x1="364" y1="126" x2="592" y2="126" />
          <line x1="364" y1="168" x2="592" y2="168" />
          <line x1="364" y1="210" x2="592" y2="210" />
          <line x1="364" y1="252" x2="592" y2="252" />
          <line x1="364" y1="294" x2="592" y2="294" />
          <line x1="440" y1="84" x2="440" y2="336" />
          <line x1="528" y1="84" x2="528" y2="336" />
        </g>
        <rect x="376" y="99" width="48" height="12" fill="#f4f4ef" />
        <rect x="452" y="99" width="52" height="12" fill="#6f6f78" />
        <rect x="540" y="99" width="38" height="12" fill={accent} />
        <g fill="#2e2e35">
          <rect x="376" y="143" width="42" height="8" />
          <rect x="452" y="143" width="60" height="8" />
          <rect x="540" y="143" width="34" height="8" />
          <rect x="376" y="185" width="50" height="8" />
          <rect x="452" y="185" width="48" height="8" />
          <rect x="540" y="185" width="38" height="8" />
          <rect x="376" y="227" width="36" height="8" />
          <rect x="452" y="227" width="56" height="8" />
          <rect x="540" y="227" width="28" height="8" />
          <rect x="376" y="269" width="46" height="8" />
          <rect x="452" y="269" width="44" height="8" />
          <rect x="540" y="269" width="36" height="8" />
          <rect x="376" y="311" width="40" height="8" />
          <rect x="452" y="311" width="52" height="8" />
          <rect x="540" y="311" width="30" height="8" />
        </g>
        <g stroke="#70707c" strokeWidth="2" strokeLinecap="round">
          <line x1="108" y1="74" x2="176" y2="76" />
          <line x1="108" y1="116" x2="212" y2="114" />
          <line x1="108" y1="158" x2="190" y2="160" />
          <line x1="108" y1="200" x2="232" y2="198" />
          <line x1="108" y1="242" x2="184" y2="244" />
          <line x1="108" y1="284" x2="208" y2="282" />
          <line x1="108" y1="326" x2="168" y2="328" />
        </g>
        <line x1="48" y1="368" x2="592" y2="368" stroke="#232328" strokeWidth="1" />
        <text
          x="48"
          y="394"
          fill="#a1a1aa"
          fontFamily="JetBrains Mono, monospace"
          fontSize="12.5"
          letterSpacing="0.8"
        >
          LEDGER TO DIGITAL SYSTEM
        </text>
      </svg>
    );
  }

  if (kind === 'hard75') {
    const cells = Array.from({ length: 75 }, (_, i) => {
      const col = i % 15;
      const row = Math.floor(i / 15);
      const isFilled = i < 22;
      const isToday = i === 22;
      const strokeColors = ['#3a3a42', '#3a3a42', '#2f2f36', '#26262c', '#202025'];
      return (
        <rect
          key={i}
          x={col * 34}
          y={row * 36}
          width={26}
          height={26}
          fill={isFilled ? accent : isToday ? '#f4f4ef' : 'none'}
          stroke={isFilled || isToday ? undefined : strokeColors[row]}
          strokeWidth={isFilled || isToday ? undefined : 1.5}
        />
      );
    });

    return (
      <svg
        className="editorial-svg"
        viewBox="0 0 640 420"
        role="img"
        aria-labelledby="svg-75-title svg-75-desc"
      >
        <title id="svg-75-title">75 Hard Tracker 75-day grid illustration</title>
        <desc id="svg-75-desc">
          An editorial geometric matrix of exactly 75 squares arranged in 15 columns by 5 rows,
          highlighting the 75-day challenge progress grid motif with no numeric metrics.
        </desc>
        <rect width="640" height="420" fill="#0d0d0f" />
        <g transform="translate(65, 118)">{cells}</g>
        <line x1="65" y1="336" x2="567" y2="336" stroke="#26262a" strokeWidth="1" />
        <text
          x="65"
          y="366"
          fill="#a1a1aa"
          fontFamily="JetBrains Mono, monospace"
          fontSize="12.5"
          letterSpacing="0.8"
        >
          75-DAY PROGRESS GRID
        </text>
        <text
          x="567"
          y="366"
          textAnchor="end"
          fill={accent}
          fontFamily="JetBrains Mono, monospace"
          fontSize="12.5"
        >
          15 × 5
        </text>
      </svg>
    );
  }

  if (kind === 'jeerot') {
    return (
      <svg
        className="editorial-svg"
        viewBox="0 0 640 420"
        role="img"
        aria-labelledby="svg-jeerot-title svg-jeerot-desc"
      >
        <title id="svg-jeerot-title">JEEROT physics arc and stacked card diagram</title>
        <desc id="svg-jeerot-desc">
          Minimalist diagram showing a mobile vertical video frame overlaid with a clean parabolic
          physics trajectory curve and stacked card edges.
        </desc>
        <rect width="640" height="420" fill="#0d0d0f" />
        <g stroke="#222228" strokeWidth="1">
          <line x1="60" y1="340" x2="580" y2="340" />
          <line x1="120" y1="60" x2="120" y2="360" />
          <line x1="220" y1="60" x2="220" y2="360" />
          <line x1="320" y1="60" x2="320" y2="360" />
          <line x1="420" y1="60" x2="420" y2="360" />
          <line x1="520" y1="60" x2="520" y2="360" />
          <line x1="60" y1="100" x2="580" y2="100" />
          <line x1="60" y1="180" x2="580" y2="180" />
          <line x1="60" y1="260" x2="580" y2="260" />
        </g>
        <rect
          x="248"
          y="72"
          width="184"
          height="282"
          fill="#141418"
          stroke="#2f2f38"
          strokeWidth="1.25"
          transform="rotate(5 340 213)"
        />
        <rect
          x="228"
          y="70"
          width="184"
          height="282"
          fill="#111114"
          stroke="#3e3e49"
          strokeWidth="1.25"
          transform="rotate(-3 320 211)"
        />
        <rect
          x="228"
          y="68"
          width="184"
          height="282"
          fill="#09090b"
          stroke="#f4f4ef"
          strokeWidth="1.5"
        />
        <path
          d="M 100 320 Q 320 20 540 320"
          fill="none"
          stroke={accent}
          strokeWidth="2.75"
        />
        <g stroke={accent} strokeWidth="1.25" strokeDasharray="4 4" opacity="0.7">
          <line x1="228" y1="172" x2="412" y2="172" />
          <line x1="320" y1="170" x2="320" y2="340" />
        </g>
        <circle cx="320" cy="170" r="6" fill={accent} />
        <circle cx="100" cy="320" r="4" fill="#f4f4ef" />
        <circle cx="540" cy="320" r="4" fill="#f4f4ef" />
        <line x1="60" y1="368" x2="580" y2="368" stroke="#232328" strokeWidth="1" />
        <text
          x="60"
          y="394"
          fill="#a1a1aa"
          fontFamily="JetBrains Mono, monospace"
          fontSize="12.5"
          letterSpacing="0.8"
        >
          CONCEPT CARD &amp; PHYSICS ARC
        </text>
      </svg>
    );
  }

  return (
    <svg
      className="editorial-svg"
      viewBox="0 0 640 420"
      role="img"
      aria-labelledby="svg-dev-title svg-dev-desc"
    >
      <title id="svg-dev-title">devbydarshan editorial layout wireframe</title>
      <desc id="svg-dev-desc">
        Minimalist architectural wireframe representing a personal web development site with column
        guides and a sky-blue-accented headline block.
      </desc>
      <rect width="640" height="420" fill="#0d0d0f" />
      <rect
        x="72"
        y="62"
        width="496"
        height="296"
        fill="#09090b"
        stroke="#363640"
        strokeWidth="1.5"
      />
      <line x1="72" y1="100" x2="568" y2="100" stroke="#363640" strokeWidth="1.25" />
      <line x1="94" y1="81" x2="156" y2="81" stroke="#f4f4ef" strokeWidth="3" />
      <line x1="450" y1="81" x2="478" y2="81" stroke="#6f6f78" strokeWidth="2" />
      <line x1="490" y1="81" x2="518" y2="81" stroke="#6f6f78" strokeWidth="2" />
      <line x1="530" y1="81" x2="546" y2="81" stroke={accent} strokeWidth="2" />
      <g stroke="#1e1e24" strokeWidth="1">
        <line x1="196" y1="100" x2="196" y2="358" />
        <line x1="320" y1="100" x2="320" y2="358" />
        <line x1="444" y1="100" x2="444" y2="358" />
      </g>
      <rect x="104" y="138" width="248" height="24" fill="#f4f4ef" />
      <rect x="104" y="174" width="184" height="24" fill={accent} />
      <rect x="104" y="218" width="210" height="8" fill="#4f4f5a" />
      <rect x="104" y="234" width="168" height="8" fill="#373742" />
      <rect x="104" y="276" width="124" height="54" fill="none" stroke="#363640" strokeWidth="1.25" />
      <rect x="258" y="276" width="124" height="54" fill="none" stroke="#363640" strokeWidth="1.25" />
      <rect x="412" y="276" width="124" height="54" fill="none" stroke="#363640" strokeWidth="1.25" />
      <line x1="412" y1="138" x2="536" y2="246" stroke="#2c2c34" strokeWidth="1.25" />
      <rect x="412" y="138" width="124" height="108" fill="none" stroke="#363640" strokeWidth="1.25" />
      <line x1="72" y1="368" x2="568" y2="368" stroke="#232328" strokeWidth="1" />
      <text
        x="72"
        y="394"
        fill="#a1a1aa"
        fontFamily="JetBrains Mono, monospace"
        fontSize="12.5"
        letterSpacing="0.8"
      >
        PERSONAL SITE WIREFRAME
      </text>
    </svg>
  );
}
