function Cord({ color }: { color: string }) {
  return (
    <g fill="none">
      <path d="M-97-60Q-81-38-13-29M100-90Q80-51 13-29" strokeWidth="19" />
      <path d="M-97-60Q-81-38-13-29M100-90Q80-51 13-29" stroke={color} strokeWidth="8" />
    </g>
  )
}

export function Bandana() {
  return (
    <g>
      <path d="M-93-34Q-142-23-149-75Q-109-82-93-44Q-144-53-149-2Q-119 1-93-34Z" fill="#ffa328" />
      <path d="M-105-66Q0-27 111-96Q98-46 67-9Q53 46 3 82Q-69 51-105-66Z" fill="#ffa328" />
      <path d="M-94-48Q-37-11 91-59Q74-35 65-15Q-28 12-72-9Z" fill="#fb6930" stroke="none" />
      <path d="M-56 1Q-29 47 2 64Q41 34 50 6" fill="none" stroke="#fff5ca" strokeWidth="8" />
      <path d="M-69-43Q-12-28 45-51" fill="none" strokeWidth="5" />
      <path d="M-117-59Q-108-75-87-58Q-70-47-86-27Q-99-12-118-27Q-131-36-117-59Z" fill="#ffce4b" />
      <path d="M0-25L9-6L29-3L15 10L19 31L0 21L-18 31L-14 10L-29-3L-9-6Z" fill="#fff5ca" strokeWidth="5" />
    </g>
  )
}

export function Sailor() {
  return (
    <g>
      <path d="M-104-67Q-8-26 108-96L100-21L36 39L-50 44L-103 8Z" fill="#0966e7" />
      <path d="M-88-46L-86 0L-42 26L45 13L84-28L90-69" fill="none" stroke="#fff" />
      <path d="M-78-57Q6-37 85-79L-2 4Z" fill="#fff" />
      <path
        d="M-7-17L22-22C37 7 55 11 84 19L61 38L62 67Q17 53 4 28Q-4 57-48 78L-52 47L-81 32Q-25 12-7-17Z"
        fill="#fa4b45"
      />
      <path d="M-11 8L-30 29M17 5L38 24" stroke="#ae254b" strokeWidth="9" />
      <path d="M-31-24Q-35-42-4-40Q32-46 28-22Q31 10 1 9Q-29 13-31-24Z" fill="#ff7079" />
      <path d="M-17-23L-9-28" stroke="#ffe8e9" strokeWidth="6" />
    </g>
  )
}

export function Camera() {
  return (
    <g>
      <Cord color="#ffa328" />
      <rect x="-79" y="-52" width="31" height="23" rx="7" fill="#fa4b45" />
      <path
        d="M-81-38H-40L-29-56Q-25-63-13-63H15Q24-64 30-55L41-38H79Q97-38 97-20V42Q97 59 81 59H-81Q-97 59-97 42V-21Q-97-38-81-38Z"
        fill="#fff"
      />
      <path d="M-97-6H97V43Q97 59 81 59H-81Q-97 59-97 43Z" fill="#0966e7" />
      <path d="M-93 34Q-45 50 93 35V44Q93 56 78 55H-80Q-93 55-93 44Z" stroke="none" fill="#153f9d" />
      <path d="M-78-20H-52M52-20H75" strokeWidth="9" />
      <circle r="50" cy="10" fill="#b4dafe" />
      <circle r="34" cy="10" fill="#121f3c" />
      <path d="M-24 20Q-6 36 24 3Q27 30 5 35Q-16 38-24 20Z" fill="#467be2" stroke="none" />
      <circle cx="-10" cy="-1" r="10" fill="#fff" stroke="none" />
      <circle cx="72" cy="14" r="8" fill="#ffe04b" strokeWidth="4" />
    </g>
  )
}

export function Lucky() {
  return (
    <g>
      <Cord color="#ffe04b" />
      <path d="M-65-28L-40-60H38L65-28V61Q65 76 50 76H-50Q-65 76-65 61Z" fill="#cb3150" />
      <path d="M-51-24L-33-46H31L51-23V62H-51Z" stroke="#ffe04b" fill="#fa4b45" strokeWidth="5" />
      <path
        d="M0-37Q-24-72-35-54Q-43-31 0-37Q42-27 35-50Q29-70 0-37L-20-18M0-37L19-18"
        strokeWidth="13"
        fill="none"
      />
      <path
        d="M0-37Q-24-72-35-54Q-43-31 0-37Q42-27 35-50Q29-70 0-37L-20-18M0-37L19-18"
        stroke="#ffe391"
        strokeWidth="6"
        fill="none"
      />
      <g transform="translate(0 18)" fill="#fff5ca" stroke="none">
        {[0, 72, 144, 216, 288].map((angle) => (
          <path key={angle} transform={`rotate(${angle})`} d="M0-2Q-23-21-8-31L0-26L7-31Q23-21 0-2Z" />
        ))}
        <circle r="9" fill="#ffb31c" />
      </g>
    </g>
  )
}

export function Cape() {
  return (
    <g>
      <path d="M-81-44C-156-58-205-21-309-52Q-285 16-228 32Q-161 70-104 46Q-64 35-41-9Z" fill="#7654da" />
      <path d="M-84-33Q-170 41-294-33Q-281 9-215 33Q-141 72-86 34Z" fill="#46358e" stroke="none" />
      <path d="M-267-22Q-236-5-186-8" stroke="#a596ff" fill="none" />
      <path
        d="M-100-74Q-13-26 109-103L85-51Q121-27 113 8Q89 32 42 28Q10 68-54 54Q-89 32-131 31Q-148 0-112-36Z"
        fill="#7654da"
      />
      <path d="M-120 9Q-77 18-55 34Q0 52 37 12Q72 17 96-2" stroke="#ffe04b" strokeWidth="9" fill="none" />
      <path d="M-97-46Q-56-29 0-26Q60-46 90-72M-45-14L-72-7M42-22L62-24" strokeWidth="6" fill="none" />
      <circle r="43" cy="-3" fill="#ffb31c" />
      <circle r="30" cy="-3" fill="#ffe04b" stroke="none" />
      <path d="M9-27A27 27 0 1 0 24 10Q-10 18 9-27Z" fill="#493075" stroke="none" />
    </g>
  )
}

export function Wings() {
  return (
    <g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path
            d="M29-24C69-61 118-35 162-77Q182-36 133-14C151-13 142 21 98 19C113 43 73 62 30 34Z"
            fill="#fff"
          />
          <path
            d="M49-27Q113-25 154-59Q126-13 73-8Q107-5 132-12Q115 15 62 10Q82 16 93 23Q84 44 50 32Z"
            fill="#99dcff"
            stroke="none"
          />
          <path d="M133-14Q119-7 94-5M98 19L78 18" fill="none" strokeWidth="5" />
        </g>
      ))}
      <circle r="55" fill="#ffb31c" />
      <circle r="44" fill="#ffe04b" stroke="none" />
      <path d="M0-42L31-5L0 38L-31-5Z" fill="#00b8c9" strokeWidth="6" />
      <path d="M0-36V-4H-25Z" fill="#affff5" stroke="none" />
      <path d="M0-4V31L25-4Z" fill="#0966e7" stroke="none" />
    </g>
  )
}
