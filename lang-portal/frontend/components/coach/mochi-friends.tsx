function Eyes() {
  return (
    <g stroke="none">
      {[-24, 24].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <ellipse rx="8" ry="11" fill="#121f3c" />
          <circle cx="-2" cy="-4" r="3" fill="#fff" />
          <ellipse cx={x / 3} cy="16" rx="10" ry="5" fill="#ff898e" />
        </g>
      ))}
    </g>
  )
}

export function Chick() {
  return (
    <g>
      <path d="M-30 49Q-63 58-37 74L-6 65M30 49Q63 58 37 74L6 65" fill="#ffaf2c" />
      <path
        d="M-62-7Q-59-43-24-51Q-48-76-20-75L-2-60Q28-86 16-50Q59-46 65-2Q80 61 1 67Q-76 66-62-7Z"
        fill="#ffe04b"
      />
      <path d="M-58 20Q-11 62 62 11Q63 59 1 63Q-47 62-58 20Z" fill="#ffb31c" stroke="none" />
      <path d="M50 2Q90-20 85 7Q75 41 49 30M-58-3Q-83-7-80 15Q-66 36-49 24" fill="#ffe04b" />
      <path d="M-48-20Q-42-31-31-34" fill="none" stroke="#fff9da" />
      <g transform="translate(-10 0)">
        <Eyes />
        <path d="M-15 12Q-4-5 15 10Q6 30-15 12Z" fill="#ff9224" strokeWidth="5" />
      </g>
    </g>
  )
}

export function Teru() {
  return (
    <g transform="rotate(-12)">
      <path d="M-14-58Q-23-88 1-86Q22-84 9-54" fill="none" />
      <path d="M-29 11L-66 60Q-62 85-29 74Q-4 101 26 75Q45 88 64 69L26 8Z" fill="#fff" />
      <path d="M-27 31L-52 60Q-38 75-22 64Q-5 85 14 67Q43 78 56 63L35 31Z" fill="#b4dafe" stroke="none" />
      <path d="M-28 74L-20 48M26 75L17 50" strokeWidth="5" />
      <circle cy="-21" r="55" fill="#fff" />
      <path d="M-50-17Q-38 9-8 11Q32 16 51-25Q45 28 1 31Q-48 27-50-17Z" fill="#d4efff" stroke="none" />
      <g transform="translate(-2 -23)">
        <Eyes />
      </g>
      <path d="M-10-10Q0 4 10-10" fill="none" strokeWidth="5" />
      <path d="M-29 15Q0 26 30 15Q51 20 34 35Q0 47-32 34Q-48 26-29 15Z" fill="#fa4b45" />
      <path d="M31 23Q50-2 64 8Q77 23 40 30Q77 27 72 50Q64 67 31 33Z" fill="#fa4b45" strokeWidth="6" />
      <circle cx="33" cy="28" r="12" fill="#ffe04b" strokeWidth="5" />
    </g>
  )
}

export function Fish() {
  return (
    <g>
      <circle cx="-60" cy="-62" r="12" fill="#9de4ff" strokeWidth="5" />
      <circle cx="-81" cy="-37" r="7" fill="#9de4ff" strokeWidth="5" />
      <path d="M21-4Q54-64 87-47Q96-22 68 6Q98 23 83 54Q38 56 17 14Z" fill="#ff6862" />
      <path d="M42 0L68-23M42 16L64 30" stroke="#ffdca9" />
      <path d="M-30-37Q-17-61 24-50L14-23M-34 42L-16 68Q9 65 13 43" fill="#ffb31c" />
      <path d="M-87 10C-88-35-32-57 11-30Q60 0 10 42Q-43 76-81 33Q-89 24-81 19Z" fill="#fff" />
      <path
        d="M-82 13Q-70-31-40-35Q-23-31-31-5Q-35 21-82 13ZM-4-30Q22-28 29 5Q23 32 0 41Q-27 19-4-30Z"
        fill="#ff5542"
        stroke="none"
      />
      <circle cx="-53" cy="1" r="15" fill="#121f3c" stroke="none" />
      <circle cx="-58" cy="-4" r="6" fill="#fff" stroke="none" />
      <path d="M-78 19L-69 19M-31 1Q-22 14-34 25" fill="none" strokeWidth="5" />
      <path d="M-19 17Q-5 1 14 28Q-13 44-19 17Z" fill="#ffb31c" strokeWidth="5" />
    </g>
  )
}

export function Bunny() {
  return (
    <g>
      <path
        d="M-58-3Q-53-28-38-32C-80-102-12-116-13-38L7-40C16-119 80-88 34-30Q65-11 59 32Q55 70 2 72Q-80 77-58-3Z"
        fill="#fff"
      />
      <path
        d="M-37-40Q-56-81-39-76Q-30-72-28-42ZM18-42Q26-86 40-71Q48-66 26-38Z"
        fill="#ff97ac"
        stroke="none"
      />
      <path d="M-53 15Q-14 63 55 10Q60 65 2 68Q-39 68-53 15Z" fill="#f6c5df" stroke="none" />
      <g transform="translate(-6 4)">
        <Eyes />
      </g>
      <path d="M-12 14L0 24M-12 24L0 14" strokeWidth="5" />
      <ellipse cx="-34" cy="62" rx="22" ry="16" fill="#fff" />
      <ellipse cx="31" cy="62" rx="22" ry="16" fill="#fff" />
      <g transform="translate(40 -31)">
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            transform={`rotate(${angle})`}
            cy="-13"
            rx="9"
            ry="12"
            fill="#ff97ac"
            strokeWidth="4"
          />
        ))}
        <circle r="8" fill="#ffe04b" strokeWidth="4" />
      </g>
    </g>
  )
}

export function Firefly() {
  return (
    <g transform="rotate(-19)">
      <path d="M-21-36Q-32-69-51-67M14-43Q24-70 48-69" fill="none" strokeWidth="6" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <circle cx="49" cy="-69" r="9" fill="#ffe04b" />
          <path d="M20 0Q94-32 77 14Q66 45 29 30Q71 46 49 65Q23 73 7 26Z" fill="#99e2ff" />
          <path d="M40 13L59 7" stroke="#fff" />
        </g>
      ))}
      <ellipse cy="37" rx="37" ry="46" fill="#ffb31c" />
      <circle cy="42" r="30" fill="#ffe04b" stroke="none" />
      <path d="M0 16L7 36L26 44L7 51L0 70L-8 51L-27 44L-8 36Z" fill="#fff5ca" stroke="none" />
      <ellipse cy="-19" rx="49" ry="41" fill="#483197" />
      <path d="M-29-42Q-20-49-4-48" stroke="#aa9dff" fill="none" />
      <path d="M-6-5Q0 1 7-5" stroke="#fff" fill="none" strokeWidth="5" />
      {[-21, 21].map((x) => (
        <ellipse key={x} cx={x} cy="-17" rx="7" ry="12" fill="#fff" stroke="none" />
      ))}
    </g>
  )
}

export function Dragon() {
  return (
    <g>
      <path
        d="M-61-26Q-81-48-75-66L-56-60Q-55-80-45-84L-27-41M12-48Q31-82 43-80L40-58L61-60Q56-29 24-24"
        fill="#ffe04b"
        strokeWidth="6"
      />
      <path
        d="M-33 16Q-61 76 2 78Q60 89 72 44Q89 48 93 28Q77 31 69 14Q53 24 52 39Q33 59 24 17Z"
        fill="#39cbab"
      />
      <path d="M-25 29Q6 36 9 51L20 73Q-18 78-27 58Z" fill="#ffdf88" stroke="none" />
      <path d="M-20 53L-4 52" strokeWidth="5" />
      <path
        d="M-70-18Q-85-24-84-49L-55-43Q-9-74 33-38Q59-52 75-44L60-27L76-17L52-6L64 10L37 20C26 45-23 44-51 27Q-84 17-70-18Z"
        fill="#58dcba"
      />
      <path d="M-44-34Q-29-45-15-43M17-35L26-29" stroke="#c2ffde" />
      <g transform="translate(-21 -13)">
        <Eyes />
      </g>
      <path d="M-30-46L-11-78L-1-59L21-64L11-44Z" fill="#18a195" strokeWidth="6" />
      <ellipse cx="-26" cy="16" rx="33" ry="18" fill="#fff5ca" strokeWidth="6" />
      <path d="M-39 12L-37 16M-19 12L-18 16" strokeWidth="6" />
      <path
        d="M-30 44Q-50 30-57 47Q-59 65-33 62M8 45Q25 29 32 48Q33 65 13 62"
        fill="#39cbab"
        strokeWidth="6"
      />
    </g>
  )
}
