// All artwork is drawn in local coordinates. Windows follow a fixed pattern.
const coats = ['#ffba62', '#68c2ce', '#f18877', '#91a7e5', '#75cfa5']
export function People({ count, index }: { count: number; index: number }) {
  const delta = Math.min(28, 132 / count)
  const width = 36 + (count - 1) * delta
  return (
    <svg className="people" viewBox={`0 0 ${width} 76`} style={{ width }} aria-hidden>
      {Array.from({ length: count }, (_, i) => {
        const coat = coats[(index * 2 + i) % coats.length]
        const scale = i === count - 1 && count > 1 ? 0.76 : i % 2 ? 0.94 : 1
        const scarf = coats[(index * 2 + i + 2) % coats.length]
        return (
          <g key={i} transform={`translate(${i * delta + 18} 68) scale(${scale})`}>
            <ellipse cy="1" rx="16" ry="3" fill="#08101d" opacity=".7" />
            <path
              d="M-6-21 -6-2h-4 M6-21 6-2h4"
              fill="none"
              stroke="#7793b0"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M-7-36Q-13-34-14-20M7-36Q13-34 14-20"
              stroke={coat}
              strokeWidth="6"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M-8-38Q0-43 8-38L11-15Q0-12-11-15Z" fill={coat} />
            <path d="M-9-17H9M0-33V-16" stroke="#091522" opacity=".25" strokeWidth="1.3" />
            <rect x="-9.5" y="-56" width="19" height="19" rx="9" fill="#daa178" />
            <path d="M-10-49Q-10-62 0-62T10-49" fill={coat} />
            <circle cy="-62" r="3" fill={coat} />
            <rect x="-11" y="-54" width="22" height="5" rx="2.5" fill={scarf} />
            <path
              d="M-8-39Q0-34 8-39M3-37 6-27"
              stroke={scarf}
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M-3-47v1M4-47v1" stroke="#342630" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )
      })}
    </svg>
  )
}

export function Building({ site, stale }: { site: string; stale: boolean }) {
  const a = site === 'A'
  return (
    <svg className={'building' + (stale ? ' dim' : '')} viewBox="0 0 160 104" aria-hidden>
      <defs>
        <linearGradient id={'wall' + site} x2="0" y2="1">
          <stop stopColor={a ? '#b47750' : '#63848a'} />
          <stop offset="1" stopColor={a ? '#734538' : '#345064'} />
        </linearGradient>
        <radialGradient id={'lamp' + site}>
          <stop stopColor="#ffd47a" stopOpacity=".82" />
          <stop offset="1" stopColor="#ffae53" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="94" rx="79" ry="7" fill="#071523" />
      {[12, 144].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i ? 4 : 0})`}>
          <path d="M0 87V59" stroke="#54535b" strokeWidth="4" />
          <path d="M0 31Q-22 79 0 76Q22 78 0 31" fill="#244554" />
          <path d="M0 32Q-19 78 0 75" fill="#315764" />
        </g>
      ))}
      <path d="M24 92V35H135V92Z" fill={`url(#wall${site})`} />
      <path d="M23 36H136V42H23ZM22 62H137V65H22" fill="#131f31" opacity=".6" />
      {a ? (
        <g>
          <path d="M109 27V9H120V27" fill="#8c5140" />
          <path d="M17 36L34 17H122L142 36Z" fill="#92503a" stroke="#ec9860" strokeWidth="2" />
          <path d="M19 33H139M27 26H131M32 21H125" stroke="#5f3834" />
          <path d="M53 91V31L80 10L107 31V91Z" fill="#c07a4b" />
          <path d="M47 36L80 7L113 36" fill="none" stroke="#713b2e" strokeWidth="7" />
          <path d="M46 33L80 4L114 33" fill="none" stroke="#ffb769" strokeWidth="3" />
          <circle cx="80" cy="28" r="6" fill="#ffdf85" stroke="#834e34" strokeWidth="2" />
        </g>
      ) : (
        <g>
          <path d="M20 36V26H139V36M43 25V17H116V25" fill="#487182" stroke="#86a6a9" strokeWidth="2" />
          <path d="M62 17Q62 9 80 3Q98 9 98 17" fill="#78a2a5" />
          <path d="M18 35H141M40 25H120M55 17H105" stroke="#ebb16d" strokeWidth="3" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${33 + i * 12} 30h5`} stroke="#192f42" strokeWidth="3" />
          ))}
        </g>
      )}
      {[35, 56, 94, 115].map((x, i) => (
        <g key={x}>
          {[44, 69].map((y) => (
            <g key={y}>
              <ellipse cx={x + 5} cy={y + 6} rx="17" ry="18" fill={`url(#lamp${site})`} opacity=".62" />
              <rect
                x={x}
                y={y}
                width="10"
                height="13"
                rx={a ? 1 : 4}
                fill={i === 1 && y === 69 ? '#fca644' : '#ffe391'}
                stroke="#563930"
                strokeWidth="1.5"
              />
              <path d={`M${x + 5} ${y}v13M${x} ${y + 6}h10`} stroke="#875233" strokeWidth="1" />
            </g>
          ))}
        </g>
      ))}
      <path d="M68 93V67Q80 52 92 67V93" fill="#3c3437" />
      <path d="M72 92V68Q80 59 88 68V92" fill="#ffdb87" />
      <path d="M80 92V65M72 73H89" stroke="#915334" strokeWidth="2" />
      <path d="M18 92H142M63 96H97" stroke="#9c8469" strokeWidth="3" />
      <ellipse cx="80" cy="89" rx="32" ry="17" fill={`url(#lamp${site})`} />
    </svg>
  )
}

function Skyline() {
  const minaret = (x: number, h: number) => (
    <g key={x} transform={`translate(${x} ${130 - h})`}>
      <path d={`M-5 ${h} L-3 10H3L5 ${h}Z M-5 10V6L0 0 5 6V10Z`} />
      <path d="M-6 12H6M-6 30H6M-6 50H6" stroke="currentColor" strokeWidth="3" />
      <path d="M0 15v4M0 34v4" stroke="#ffc56b" opacity=".65" strokeWidth="2" />
    </g>
  )
  return (
    <svg viewBox="0 0 1000 155" preserveAspectRatio="none" className="skyline" aria-hidden>
      <g fill="#253e54" opacity=".74">
        {Array.from({ length: 65 }, (_, i) => (
          <rect
            key={i}
            x={i * 16}
            y={84 + Math.sin(i * 25) * 14 + ((i * 7) % 24)}
            width={13 + (i % 16)}
            height="65"
          />
        ))}
      </g>
      <g fill="currentColor" color="#102338">
        <g transform="translate(225 14)">
          <path d="M-15 118L-5 1H5L15 118ZM-5 0 0-10 5 0" />
          {[12, 32, 54, 81].map((y, i) => (
            <path key={y} d={`M${-8 - i * 2} ${y}h${16 + i * 4}`} stroke="#13283b" strokeWidth="5" />
          ))}
          <path d="m-3 6-4 96M2 5l2 80" stroke="#ca8d55" strokeWidth="1.7" opacity=".5" />
        </g>
        <g transform="translate(416 18)">
          <path
            fillRule="evenodd"
            d="M2 110V41H-3V34H6V25H19V15H66V25H79V34H88V41H83V110H58V72Q43 44 27 72V110Z"
          />
          <path
            d="M0 39H85 M6 47H79 M21 20H63 M10 50V91 M74 50V92"
            stroke="#b07652"
            opacity=".54"
            strokeWidth="2"
          />
        </g>
        {minaret(640, 88)}
        {minaret(784, 88)}
        {minaret(669, 60)}
        {minaret(755, 60)}
        <rect x="642" y="90" width="142" height="45" />
        {[676, 712, 748].map((x, i) => (
          <g key={x} transform={`translate(${x} 93) scale(${i === 1 ? 1.35 : 0.86})`}>
            <path d="M-17 0Q-25-17 0-31Q25-17 17 0 M0-29V-40" stroke="#102338" strokeWidth="2" />
            <path d="M-12 0Q-19-17 0-29" fill="none" stroke="#b77a49" opacity=".5" />
          </g>
        ))}
      </g>
      {Array.from({ length: 53 }, (_, i) => {
        const y = 96 + ((i * 47) % 33)
        return (
          <g key={i} transform={`translate(${i * 19} ${y})`}>
            <path d="M0 66V0H24V66" fill={i % 2 ? '#0a1b2c' : '#0d1f31'} />
            {Array.from({ length: i % 5 }, (_, j) => (
              <rect
                key={j}
                width="3"
                height="4"
                x={3 + (j % 3) * 6}
                y={5 + Math.floor(j / 3) * 9}
                fill={i % 3 ? '#ffbd6d' : '#7592ad'}
                opacity={0.35 + (i % 6) * 0.1}
              />
            ))}
          </g>
        )
      })}
      <path d="M0 142Q350 118 565 140T1000 133V155H0Z" fill="#081827" />
    </svg>
  )
}

export function City() {
  return (
    <div className="city" aria-hidden>
      <svg className="roads" viewBox="0 0 960 560" preserveAspectRatio="none">
        <defs>
          <pattern
            id="grid"
            width="290"
            height="210"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-19)"
          >
            <path
              d="M2 2H290V210H2ZM30 0V210M135 0V210M192 0V210M0 61H290M0 103H290M0 183H290"
              fill="none"
              stroke="#45657b"
              strokeWidth="2.1"
            />
            <path
              d="M16 0V210M56 0V210M78 0V210M96 0V210M171 0V210M230 0V210M255 0V210M0 20H290M0 45H290M0 74H290M0 136H290M0 162H290"
              fill="none"
              stroke="#557186"
              strokeWidth=".9"
            />
          </pattern>
        </defs>
        <path d="M0 0H960V560H0Z" fill="url(#grid)" opacity=".18" />
        <g fill="none" stroke="#35556e" strokeWidth="5" opacity=".32">
          <path d="M-80 423L376 232Q453 201 459 93L466-20 M136-10Q231 120 370 221L610 425 M0 168L485 240Q615 239 796 381L1031 414 M650-40L693 188L968 92 M19 520L422 355L740 298L964 361" />
          <circle cx="404" cy="225" r="53" />
          <circle cx="404" cy="225" r="25" />
          <path d="M380 8L405 225L188 487M687 204L412 226L16 58" strokeWidth="2" />
        </g>
        <path
          d="M552-33C500 67 650 129 608 212S478 301 522 395S636 425 598 570"
          fill="none"
          stroke="#245674"
          strokeWidth="35"
          opacity=".49"
        />
        <path
          d="M562-33C510 67 660 129 618 212S488 301 532 395S646 425 608 570"
          fill="none"
          stroke="#5197b7"
          strokeWidth="1.5"
          opacity=".35"
        />
        <path d="M554 138L658 107M453 318L551 332" fill="none" stroke="#1e3a52" strokeWidth="9" />
      </svg>
      <div className="haze" />
      <svg className="stars" viewBox="0 0 960 500" preserveAspectRatio="none">
        {Array.from({ length: 100 }, (_, i) => (
          <circle
            key={i}
            cx={19 + ((i * 313) % 932)}
            cy={6 + ((i * i * 19) % 471)}
            r={i % 6 === 0 ? 1.5 : 0.8}
            fill={i % 3 ? '#bddfff' : '#ffcf83'}
            opacity={0.22 + (i % 4) * 0.13}
          />
        ))}
      </svg>
      <Skyline />
    </div>
  )
}
