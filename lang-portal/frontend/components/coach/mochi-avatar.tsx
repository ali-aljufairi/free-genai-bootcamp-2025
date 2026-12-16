"use client"

import { Bandana, Camera, Cape, Lucky, Sailor, Wings } from "./mochi-collars"
import { Bunny, Chick, Dragon, Firefly, Fish, Teru } from "./mochi-friends"
import { Beret, Chef, Fox, Frog, Riceball, Sprout, Straw, Wizard } from "./mochi-hats"

type MochiAvatarProps = {
  pose: "hello" | "cheer" | "think"
  headwear?: string
  neckwear?: string
  friend?: string
  scene?: string
  alt?: string
  className?: string
  width?: number
  height?: number
}

const body = "translate(22 24) scale(.93)"
const face = body + " rotate(-6 340 222)"
const ink = "#121f3c"

function Sakura() {
  return (
    <g transform="translate(201 93) rotate(-12)">
      <path d="M-17 5Q-47-40-88-16Q-65 18-17 5M-26 11Q-69 0-77 42Q-37 55-26 11Z" fill="#70caff" />
      <path d="M-67-9L-29 2M-60 30L-31 13" fill="none" strokeWidth="5" />
      {[0, 72, 144, 216, 288].map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path d="M-15-19Q-42-52-14-69Q-8-73 0-58Q8-73 14-69Q42-52 15-19L0-8Z" fill="#ff97ac" />
          <path d="M-17-26Q-14-42-6-33L0-48L6-33Q14-42 17-26L1-11Z" fill="#fa4b63" stroke="none" />
          <path d="M-17-47L-15-53" fill="none" stroke="#ffe8e9" strokeWidth="6" />
        </g>
      ))}
      <circle r="21" fill="#ffb31c" />
      <circle cx="-2" cy="-4" r="14" fill="#ffe04b" stroke="none" />
      <circle cx="-6" cy="-8" r="5" fill="#fff" stroke="none" />
    </g>
  )
}

function Captain() {
  return (
    <>
      <path d="M233 89Q191 51 239 34C286 17 321-24 397 9C455 32 485 49 447 84L422 103L251 106Z" fill="#fff" />
      <path
        d="M225 54C263 72 381 7 452 41Q478 61 430 89L246 95Q217 73 225 54Z"
        fill="#b4dafe"
        stroke="none"
      />
      <path d="M241 77Q349 35 446 72L432 107Q344 76 251 111Z" fill="#0966e7" />
      <path d="M249 102Q340 67 437 95Q420 131 353 118Q304 107 242 119Q232 112 249 102Z" fill={ink} />
      <path d="M255 94Q351 83 430 90" stroke="#ffe04b" strokeWidth="8" fill="none" />
      <path
        d="M315 54L274 46Q278 59 288 62Q291 78 318 78M359 54L399 45Q395 58 387 62Q382 79 356 78"
        fill="#ffe04b"
        strokeWidth="5"
      />
      <circle cx="337" cy="62" r="26" fill="#ffb31c" strokeWidth="6" />
      <path
        d="M337 42L343 55L358 57L347 67L349 81L337 74L325 81L327 67L316 57L331 55Z"
        fill={ink}
        stroke="none"
      />
      <path d="M369 110Q398 114 413 103" stroke="#467be2" strokeWidth="6" fill="none" />
    </>
  )
}

function Crown() {
  return (
    <g transform="rotate(6 335 73)">
      <path d="M239 24L298 54L342-1L384 54L444 24L422 101Q340 84 262 108Z" fill="#ffe04b" />
      <path
        d="M253 59Q289 87 311 54L330 85L362 55Q386 92 434 49L420 96Q344 81 264 102Z"
        fill="#ffb31c"
        stroke="none"
      />
      <path d="M263 89Q344 65 422 84Q437 96 421 109Q341 92 265 115Q248 104 263 89Z" fill="#ffe04b" />
      <path d="M341 37L361 59L342 83L321 59Z" fill="#fa4b45" strokeWidth="6" />
      <path d="M335 57L341 50M273 96Q296 89 312 89" stroke="#fff" strokeWidth="6" />
      {[
        [239, 24],
        [342, -1],
        [444, 24],
      ].map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r="13" fill="#ffb31c" strokeWidth="6" />
      ))}
    </g>
  )
}

function StarBell() {
  return (
    <g transform="translate(351 408)">
      <circle r="46" fill="#ffb31c" />
      <path d="M-42 1Q-39-44 1-42Q39-40 42 0Q23 28-42 1Z" fill="#ffe04b" stroke="none" />
      <path d="M-30-15Q-27-25-17-28" fill="none" stroke="#fff" strokeWidth="7" />
      <path d="M0-26L8-9L26-6L13 7L16 24L0 16L-17 24L-13 7L-26-6L-8-9Z" fill={ink} stroke="none" />
      <path d="M0 14V43" strokeWidth="6" />
    </g>
  )
}

function Bow() {
  return (
    <g transform="translate(351 407) rotate(-7)">
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path
            d="M-25-23C-74-61-120-90-120-36Q-110-5-124 31C-130 75-82 58-26 21Q-41 0-25-23Z"
            fill="#fa4b45"
          />
          <path d="M-116 23Q-85 29-37 5L-33 21Q-118 79-120 34Z" fill="#b03050" stroke="none" />
          <path d="M-81-14Q-53-14-35 4Q-61 0-73 11" fill="#b03050" strokeWidth="5" />
          <path d="M-106-33Q-109-57-84-43" stroke="#ffb4ab" strokeWidth="7" fill="none" />
        </g>
      ))}
    </g>
  )
}

function Scarf() {
  return (
    <>
      <path
        d="M263 346C181 338 141 267 37 304L91 325L68 354Q111 333 149 347Q170 336 187 346C197 333 233 338 241 366L266 382Z"
        fill="#0966e7"
      />
      <path d="M104 297L121 300L127 339L110 340Z" fill="#ffe04b" stroke="none" />
      <path d="M142 312Q199 329 222 341Q211 335 186 345L149 341Z" fill="#153f9d" stroke="none" />
      <path d="M237 345Q292 362 349 347Q411 342 463 295Q485 315 465 348Q395 400 262 386Z" fill="#0966e7" />
      <path d="M295 372Q388 386 454 336" fill="none" stroke="#153f9d" strokeWidth="10" />
      <path d="M397 342Q428 333 451 315" fill="none" stroke="#70caff" strokeWidth="6" />
      <path d="M262 377C284 426 224 426 232 467L258 456L279 477C301 450 327 415 293 375Z" fill="#0966e7" />
      <path d="M250 429L261 416L301 432L294 447Z" fill="#ffe04b" stroke="none" />
      <path d="M241 363Q247 333 277 344C325 340 324 389 294 396Q234 410 241 363Z" fill="#0966e7" />
      <path d="M255 364Q256 352 273 354" fill="none" stroke="#70caff" strokeWidth="7" />
    </>
  )
}

function Headphones({ band }: { band?: boolean }) {
  if (band)
    return (
      <>
        <path d="M133 201C115-35 543-46 543 200" stroke={ink} strokeWidth="37" fill="none" />
        <path d="M133 201C115-35 543-46 543 200" stroke="#70caff" strokeWidth="22" fill="none" />
      </>
    )
  return (
    <>
      {["translate(126 223) rotate(-8)", "translate(548 212) rotate(8) scale(-1 1)"].map((transform) => (
        <g key={transform} transform={transform}>
          <rect x="4" y="-60" width="55" height="121" rx="24" fill={ink} />
          <path d="M30-50Q49-55 50-31L50 4" stroke="#467be2" strokeWidth="7" fill="none" />
          <rect x="-30" y="-58" width="62" height="115" rx="28" fill="#0966e7" />
          <path d="M-25-13Q-22-47 8-47L11-46" stroke="#70caff" strokeWidth="8" fill="none" />
          <path d="M2-24L9-7L25-5L13 7L15 23L1 16L-14 23L-11 7L-22-5L-6-7Z" fill="#ffe04b" strokeWidth="4" />
        </g>
      ))}
    </>
  )
}

const hats = new Map([
  ["sakura", { art: <Sakura />, box: "100 10 190 172", at: "translate(-11 -2)" }],
  ["captain", { art: <Captain />, box: "203 -12 276 147", at: "" }],
  ["crown", { art: <Crown />, box: "219 -25 254 163", at: "" }],
  ["sprout", { art: <Sprout />, box: "-106 -4 212 115", at: "translate(334 0)" }],
  ["riceball", { art: <Riceball />, box: "-96 -10 192 135", at: "translate(336 0)" }],
  ["beret", { art: <Beret />, box: "-137 -18 271 156", at: "translate(335 4)" }],
  ["chef", { art: <Chef />, box: "-118 -16 231 135", at: "translate(335 0)" }],
  ["frog", { art: <Frog />, box: "-117 -5 234 133", at: "translate(338 0)" }],
  ["straw", { art: <Straw />, box: "-140 -8 280 138", at: "translate(337 0)" }],
  ["wizard", { art: <Wizard />, box: "-138 -17 276 146", at: "translate(339 0)" }],
  ["fox", { art: <Fox />, box: "-112 -110 220 234", at: "translate(190 93)" }],
])

const collars = new Map([
  [
    "bow",
    {
      art: (
        <>
          <Bow />
          <StarBell />
        </>
      ),
      box: "211 317 280 179",
      at: "",
    },
  ],
  [
    "scarf",
    {
      art: (
        <>
          <Scarf />
          <StarBell />
        </>
      ),
      box: "28 284 461 205",
      at: "",
    },
  ],
  [
    "headphones",
    {
      art: (
        <>
          <Headphones band />
          <Headphones />
        </>
      ),
      box: "74 -8 524 308",
      at: "",
    },
  ],
  ["bandana", { art: <Bandana />, box: "-158 -105 279 198", at: "translate(351 408)" }],
  ["sailor", { art: <Sailor />, box: "-114 -106 232 194", at: "translate(351 408)" }],
  ["camera", { art: <Camera />, box: "-114 -105 229 175", at: "translate(351 408)" }],
  ["lucky", { art: <Lucky />, box: "-114 -105 229 190", at: "translate(351 408)" }],
  ["cape", { art: <Cape />, box: "-319 -114 444 187", at: "translate(351 408)" }],
  ["wings", { art: <Wings />, box: "-178 -87 356 153", at: "translate(351 408)" }],
])

const friends = new Map([
  ["chick", { art: <Chick />, box: "-91 -86 187 171" }],
  ["teru", { art: <Teru />, box: "-80 -97 173 207" }],
  ["fish", { art: <Fish />, box: "-100 -84 200 162" }],
  ["bunny", { art: <Bunny />, box: "-74 -101 150 189" }],
  ["firefly", { art: <Firefly />, box: "-92 -104 200 205" }],
  ["dragon", { art: <Dragon />, box: "-93 -94 196 182" }],
])

export function SceneArt({ scene }: { scene: string }) {
  return <image href={`/mochi/scene-${scene}.svg`} width="640" height="569" />
}

export function AccessoryIcon({ id, className }: { id: string; className?: string }) {
  const item = hats.get(id) ?? collars.get(id) ?? friends.get(id)
  if (!item) return null
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={item.box}
      className={className}
      aria-hidden="true"
      stroke={ink}
      strokeWidth="7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {item.art}
    </svg>
  )
}

export function MochiAvatar({
  pose,
  headwear = "none",
  neckwear = "none",
  friend = "none",
  scene = "none",
  alt = "",
  className,
  width,
  height,
}: MochiAvatarProps) {
  const hat = hats.get(headwear)
  const collar = collars.get(neckwear)
  const companion = friends.get(friend)
  const framed = scene !== "none"
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 640 569"
      width={width ?? Math.round(((height ?? 569) * 640) / 569)}
      height={height ?? Math.round(((width ?? 640) * 569) / 640)}
      className={className}
      data-mochi={pose}
      data-headwear={headwear}
      data-neckwear={neckwear}
      data-friend={friend}
      data-scene={framed ? scene : undefined}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt || undefined}
      stroke={ink}
      strokeWidth="7"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {framed && <SceneArt scene={scene} />}
      <g transform={framed ? "translate(106 177) scale(.67)" : undefined}>
        {neckwear === "headphones" && (
          <g transform={face}>
            <Headphones band />
          </g>
        )}
        <image href={`/mochi/${pose}.svg`} width="640" height="569" />
        {collar && neckwear !== "headphones" && <g transform={body + " " + collar.at}>{collar.art}</g>}
        {neckwear === "headphones" && (
          <g transform={face}>
            <Headphones />
          </g>
        )}
        {hat && <g transform={face + " " + hat.at}>{hat.art}</g>}
        {companion && <g transform="translate(530 456)">{companion.art}</g>}
      </g>
    </svg>
  )
}
