export function Sprout() {
  return (
    <g>
      <path d="M-8 98Q-2 61-26 31L-8 41Q7 50 10 86Q7 100-8 98Z" fill="#30b58a" />
      <path d="M-7 55C-42 75-80 58-97 16Q-24-9-7 55Z" fill="#76df84" />
      <path d="M-87 24Q-45 53-12 48Q-44 75-87 24Z" fill="#1bab81" stroke="none" />
      <path d="M-5 63C-3 17 43-1 95 9C85 58 44 84-5 63Z" fill="#b3ed5e" />
      <path d="M4 62Q54 61 87 22Q64 79 4 62Z" fill="#4dc475" stroke="none" />
      <path d="M-1 64Q23 43 55 30M-10 53Q-30 33-56 28" fill="none" strokeWidth="5" />
      <path d="M16 34Q31 21 50 20M-46 24L-56 23" fill="none" stroke="#eeffd0" strokeWidth="6" />
      <path d="M-35 102Q-24 82-7 91Q8 71 32 92L36 101" fill="#fff" />
    </g>
  )
}

export function Riceball() {
  return (
    <g>
      <path
        d="M-84 84Q-80 65-35 15Q-4-16 27 9Q65 41 84 77C100 116 63 116 35 112Q-7 107-46 114Q-94 121-84 84Z"
        fill="#fff"
      />
      <path
        d="M-80 89Q-27 109 34 92Q73 86 71 60Q105 117 42 109Q-1 102-55 111Q-84 113-80 89Z"
        fill="#b4dafe"
        stroke="none"
      />
      <path d="M-26 112L-29 65Q-23 55 26 61L29 111Q-4 116-26 112Z" fill="#154956" />
      <path d="M-17 77L-11 70M-16 94L3 74" stroke="#59a799" strokeWidth="5" />
      <circle cx="-2" cy="31" r="17" fill="#fb4950" strokeWidth="5" />
      <path d="M-9 27L-5 23" stroke="#ffbcc3" strokeWidth="5" />
      <path d="M-52 56L-48 51M-60 78L-62 71M47 61L51 66M31 39L35 43M-27 33L-31 37" strokeWidth="5" />
    </g>
  )
}

export function Beret() {
  return (
    <g transform="rotate(9 0 70)">
      <path d="M-16 34Q-9 15 10 5Q29 6 20 19L5 32" fill="#ce2a4c" />
      <path d="M-84 81Q-6 56 84 76L73 105Q-8 87-80 115Z" fill="#a82b54" />
      <path
        d="M-86 100C-134 98-136 56-95 38C-58 23-45 28-18 19Q49-4 100 33C137 65 102 98 69 92Q6 70-86 100Z"
        fill="#fa4b45"
      />
      <path
        d="M-115 75Q-86 89-24 70Q76 53 109 58Q110 91 71 88Q4 66-87 96Q-113 95-115 75Z"
        fill="#d82b55"
        stroke="none"
      />
      <path d="M-99 63Q-87 49-64 47M-49 44L-42 43" fill="none" stroke="#ffb4ab" strokeWidth="8" />
      <path
        d="M45 35L55 50L74 47L63 64L71 83L51 76L36 87L36 67L20 55L40 53Z"
        strokeWidth="5"
        fill="#ffe04b"
      />
    </g>
  )
}

export function Chef() {
  return (
    <g>
      <path
        d="M-76 105L-81 73C-134 58-98-9-55 19Q-35-19 3 4Q34-14 54 18C102 0 122 63 76 74L68 108Q-8 92-76 105Z"
        fill="#fff"
      />
      <path
        d="M-92 60Q-69 71-55 52Q-43 66-24 59Q5 69 29 51Q69 69 94 45Q95 61 74 70L65 103L-72 97L-76 70Z"
        fill="#c1e4ff"
        stroke="none"
      />
      <path
        d="M-57 19Q-64 33-55 44M54 18L58 32M2 4L9 14M-27 69L-31 46M24 69L28 47"
        fill="none"
        strokeWidth="5"
      />
      <path d="M-79 80Q-4 61 77 78L74 106Q3 94-76 109Z" fill="#fff" />
      <path d="M-62 91Q-12 79 58 89" fill="none" stroke="#fa4b45" />
    </g>
  )
}

export function Frog() {
  return (
    <g>
      <path
        d="M-103 93Q-101 69-81 52C-94 7-47-13-26 23Q1 18 27 23C50-12 94 10 81 52Q110 78 101 106L-98 110Z"
        fill="#60d591"
      />
      {[-54, 54].map((x) => (
        <g key={x} transform={`translate(${x} 35)`}>
          <circle r="24" fill="#fff" strokeWidth="5" />
          <circle cx="-2" cy="1" r="13" fill="#121f3c" stroke="none" />
          <circle cx="2" cy="-5" r="5" fill="#fff" stroke="none" />
          <ellipse cy="38" rx="17" ry="9" fill="#ff898e" stroke="none" />
        </g>
      ))}
      <path d="M-25 56Q0 77 24 56" strokeWidth="6" fill="none" />
      <path d="M-102 91Q3 65 100 91Q116 107 96 114Q-2 96-95 118Q-113 111-102 91Z" fill="#b3ed5e" />
      <path d="M-85 101L-43 95" stroke="#fff" strokeWidth="6" />
    </g>
  )
}

export function Straw() {
  return (
    <g>
      <path d="M-86 86Q-80-5 4 2Q77 4 80 83" fill="#ffcd5f" />
      <path d="M-66 62Q-34 7 6 11Q-50 2-66 62Z" fill="#fff4ad" stroke="none" />
      <path
        d="M-40 36L-31 41M-18 35L-11 40M28 35L37 40M47 30L53 35M1 16L9 21"
        strokeWidth="5"
        stroke="#ba632a"
      />
      <path d="M-79 55Q3 75 76 51L84 84L-86 87Z" fill="#fa4b45" />
      <path
        d="M-130 107Q-120 85-75 78Q8 66 82 79Q136 89 128 108C118 130 71 102-3 106Q-63 107-111 117Q-132 121-130 107Z"
        fill="#ffe391"
      />
      <path
        d="M-103 105Q-9 80 104 100"
        fill="none"
        strokeWidth="5"
        stroke="#db8b36"
        strokeDasharray="10 13"
      />
      <path
        d="M-70 54Q-78 28-58 29Q-36 28-46 52Q-22 44-20 63Q-24 84-45 73Q-46 98-66 91Q-85 82-67 70Q-95 76-92 58Q-87 41-70 54Z"
        fill="#fff"
        strokeWidth="5"
      />
      <circle cx="-56" cy="61" r="12" fill="#ffb31c" strokeWidth="5" />
    </g>
  )
}

export function Wizard() {
  return (
    <g>
      <path d="M-88 93Q-73 69-51 13C-38-15 35-4 67 35Q43 34 29 42Q61 74 89 85Z" fill="#7654da" />
      <path d="M-80 86Q-60 61-45 18Q-16-4 45 21Q-23 8-28 35Q-34 71-80 86Z" fill="#a596ff" stroke="none" />
      <path d="M-73 60Q-28 75 52 55L73 80L-85 95Z" fill="#ffb31c" />
      <path d="M-116 92Q-6 65 115 86Q136 94 112 115Q-1 94-115 119Q-145 104-116 92Z" fill="#6143b6" />
      <path d="M-108 100Q-69 90-44 91" fill="none" stroke="#b2abff" strokeWidth="6" />
      <path
        d="M-4 47L6 63L28 64L13 78L18 99L-3 89L-22 100L-19 79L-36 65L-13 62Z"
        fill="#ffe04b"
        strokeWidth="5"
      />
      <path d="M67 19L74 34L91 42L74 49L67 66L59 49L43 42L59 34Z" fill="#ffe04b" strokeWidth="5" />
      <path d="M-28 30L-18 23M-3 22L0 22" stroke="#fff" strokeWidth="6" />
    </g>
  )
}

export function Fox() {
  return (
    <g transform="rotate(-20)">
      <path d="M-62 36Q-81 57-70 73Q-60 86-77 94L-32 91Q-33 64-51 58L-45 36" fill="#fa4b45" />
      <path
        d="M-70-14Q-82-42-73-79Q-42-74-23-49Q0-58 23-49Q44-77 73-79Q82-42 70-14Q81 36 19 66Q0 79-19 66Q-81 36-70-14Z"
        fill="#fff"
      />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path
            d="M38-45L63-62L61-25ZM20-15Q39-42 56-18Q40-25 20-15M39 22L65 5L59 20L29 33L47 31L32 43L17 39Z"
            stroke="none"
            fill="#fa4b45"
          />
          <path d="M13 10Q28-4 53-9Q44 20 13 10Z" fill="#121f3c" strokeWidth="4" />
        </g>
      ))}
      <path d="M0-42L11-23L0-8L-11-23Z" fill="#fa4b45" stroke="none" />
      <path d="M-7 30L0 36L7 30ZM0 36V41M-15 45Q-9 51 0 41Q9 51 15 45" fill="none" strokeWidth="5" />
      <circle cx="-59" cy="56" r="13" fill="#ffe04b" strokeWidth="5" />
    </g>
  )
}
