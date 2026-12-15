const art = {
  home: (
    <>
      <path fill="#f3a342" d="M7 18h26v15q0 4-4 4H11q-4 0-4-4Z" />
      <path fill="#ffc85b" d="m7 18 13-9 13 9v14H7Z" />
      <path
        stroke="#e64343"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 20 20 7l16 13"
      />
      <path
        stroke="#ff6969"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 17 20 4l16 13"
      />
      <path fill="#af6027" d="M15 37V26a5 5 0 0 1 10 0v11Z" />
      <circle fill="#ffde74" cx="22" cy="31" r="1.5" />
    </>
  ),
  bars: (
    <>
      {[14, 24, 32].map((h, i) => (
        <g key={h}>
          <rect
            x={3 + 12 * i}
            y={37 - h}
            width="10"
            height={h}
            rx="3"
            fill={['#129ad7', '#419c05', '#f49d05'][i]}
          />
          <rect
            x={3 + 12 * i}
            y={34 - h}
            width="10"
            height={h}
            rx="3"
            fill={['#49c0f8', '#89e219', '#ffc800'][i]}
          />
        </g>
      ))}
    </>
  ),
  star: (
    <>
      <path fill="#ec9800" d="M20 3 26 14 39 17 30 26 32 39 20 33 8 39 10 26 1 17 14 14Z" />
      <path
        fill="#ffd532"
        stroke="#ffd532"
        strokeWidth="3"
        strokeLinejoin="round"
        d="M20 4 25 14 36 15 28 23 30 34 20 29 10 34 12 23 4 15 15 14Z"
      />
      <path stroke="#fff4a8" strokeWidth="4" strokeLinecap="round" d="m16 18 4-7" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="5" width="34" height="33" rx="7" fill="#7950bc" />
      <rect x="3" y="2" width="34" height="33" rx="7" fill="#c38bfd" />
      <path fill="#fff" d="M8 7h8v8H8Zm16 0h8v8h-8Zm-8 8h8v8h-8Zm-8 8h8v8H8Zm16 0h8v8h-8Z" />
    </>
  ),
  settings: (
    <g fill="#89a5b4">
      {[0, 45, 90, 135].map((angle) => (
        <rect key={angle} x="16" y="1" width="8" height="38" rx="2" transform={`rotate(${angle} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="15" />
      <circle cx="20" cy="20" r="7" fill="var(--paper)" stroke="#d8e6ed" strokeWidth="3" />
    </g>
  ),
  sync: (
    <>
      <path fill="#1cb0f6" d="M11 33a9 9 0 0 1-2-18 12 12 0 0 1 23 2 8 8 0 0 1-1 16Z" />
      <path
        stroke="#fff"
        strokeWidth="4"
        d="m14 21 6-6 6 6m-6-4v11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  fire: (
    <>
      <path
        fill="#ff8200"
        d="M19 1c1 10-10 12-10 20l-4-5C-3 46 41 45 34 13l-5 5C29 10 24 6 19 1Z"
      />
      <path fill="#ffd230" d="M20 18c-1 5-7 7-7 12a7 7 0 0 0 14 0c0-6-5-8-7-12Z" />
    </>
  ),
  trophy: (
    <>
      <path
        stroke="#ff9600"
        strokeWidth="4"
        d="M12 9H4q0 13 12 13m12-13h8q0 13-12 13M20 23v10m-8 2h16"
        strokeLinecap="round"
      />
      <path fill="#ffcb03" d="M9 5h22v9a11 12 0 1 1-22 0Z" />
      <path fill="#fff1a3" d="m20 8 2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z" />
    </>
  ),
  shield: (
    <>
      <path fill="#58cc02" d="m20 2 15 6v11q0 10-15 19Q5 29 5 19V8Z" />
      <path
        d="m13 19 5 5 9-10"
        stroke="white"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  target: (
    <>
      <circle cx="19" cy="21" r="17" fill="#ff6060" />
      <circle cx="19" cy="21" r="10" stroke="white" strokeWidth="5" />
      <path d="M19 21 35 5" stroke="#147da6" strokeWidth="4" strokeLinecap="round" />
      <path fill="#57cbff" d="m27 6 8-5v5h5l-7 7h-6Z" />
    </>
  ),
  rook: (
    <>
      <path fill="#58cc02" d="M4 4h8v7h4V4h8v7h4V4h8v12l-6 6 2 9H8l2-9-6-6Z" />
      <rect x="5" y="32" width="30" height="6" rx="3" fill="#48ab00" />
      <path d="M10 15h18" stroke="#93e43e" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  refresh: (
    <path
      d="M33 16a14 14 0 1 0-1 12M33 6v11H22"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  pawn: (
    <path
      stroke="currentColor"
      strokeWidth="2.5"
      fill="currentColor"
      d="M9 34h22v-3H9Zm3-7h16l-5-9a7 7 0 1 0-6 0Z"
    />
  ),
};
export function Icon({ name, size = 32 }: { name: keyof typeof art; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      {art[name]}
    </svg>
  );
}

export function Knight() {
  return (
    <svg className="knight" viewBox="0 0 360 236" aria-hidden="true">
      <ellipse cx="176" cy="210" rx="121" ry="15" fill="var(--line)" />
      <g transform="translate(176 133) scale(1 .38) rotate(45)">
        <rect x="0" y="11" width="176" height="176" rx="14" fill="#239e9a" />
        <rect width="176" height="176" rx="14" fill="#b9f1e2" />
        {Array.from(
          { length: 16 },
          (_, i) =>
            (i + Math.floor(i / 4)) % 2 === 1 && (
              <rect
                key={i}
                x={(i % 4) * 44}
                y={Math.floor(i / 4) * 44}
                width="44"
                height="44"
                rx="5"
                fill="#53d3b2"
              />
            ),
        )}
      </g>
      <ellipse cx="175" cy="184" rx="68" ry="11" fill="#209e91" opacity=".5" />
      <g fill="#46a600">
        <path d="M131 160q25-21 22-48l-23 13q-19 10-32-3t3-30l37-41q17-19 43-16 60 7 71 91 2 13-11 13l-13-3 1 25Z" />
        <path d="m143 59 3-32q0-9 9-5l25 23Z" />
      </g>
      <path
        fill="#58cc02"
        d="M126 162q38-27 31-63l-31 16q-16 8-27-4t4-26l33-35q16-15 45-11 47 7 47 91v32Z"
      />
      <path fill="#89e219" d="M104 85q-13 12-5 23t24 9l21-10-22-29Z" />
      <ellipse cx="111" cy="97" rx="4" ry="6" transform="rotate(35 111 97)" fill="#398900" />
      <rect x="144" y="53" width="33" height="40" rx="17" fill="white" />
      <rect x="149" y="61" width="16" height="25" rx="8" fill="#364b56" />
      <circle cx="154" cy="67" r="4" fill="white" />
      <path
        d="M173 102q15 9 22-7"
        fill="none"
        stroke="#358600"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path fill="#ffce07" d="m165 36-4-23 19 12 14-19 7 23 24-7-16 26Z" />
      <path d="m166 35 43 12" stroke="#ff9e00" strokeWidth="8" strokeLinecap="round" />
      <path d="M140 145h76" stroke="#89e219" strokeWidth="10" strokeLinecap="round" />
      <rect x="112" y="161" width="128" height="25" rx="12" fill="#3c9300" />
      <rect x="112" y="155" width="128" height="23" rx="11" fill="#78da11" />
      <path d="M125 162h32" stroke="#b6f565" strokeWidth="6" strokeLinecap="round" />
      {[
        [61, 66, 1],
        [269, 56, 0.75],
        [293, 119, 1],
        [81, 139, 0.55],
      ].map(([x, y, k], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) scale(${k})`}
          d="M0-17Q3-2 15 0 3 2 0 17-3 2-15 0-3-2 0-17Z"
          fill={i % 2 ? '#49c0f8' : '#ffc700'}
        />
      ))}
    </svg>
  );
}
