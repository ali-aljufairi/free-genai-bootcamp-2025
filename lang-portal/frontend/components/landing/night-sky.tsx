"use client"

import { useEffect, useRef } from "react"

interface Star {
  x: number
  y: number
  r: number
  base: number
  speed: number
  phase: number
}

interface Meteor {
  x: number
  y: number
  vx: number
  vy: number
  life: number
}

/**
 * The hero's sky: a canvas of twinkling stars with an occasional shooting star.
 * Stars thin out towards the horizon. Pauses off-screen and when the tab is hidden,
 * and renders a still frame for reduced-motion users.
 */
export function NightSky({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let stars: Star[] = []
    let meteor: Meteor | null = null
    let width = 0
    let height = 0
    let frame = 0
    let visible = true
    let nextMeteorAt = performance.now() + 2500

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const count = Math.min(420, Math.floor((width * height) / 2600))
      stars = Array.from({ length: count }, () => {
        // Bias stars towards the top of the sky
        const y = Math.pow(Math.random(), 1.7) * height * 0.85
        return {
          x: Math.random() * width,
          y,
          r: Math.random() < 0.06 ? 1.4 + Math.random() * 0.8 : 0.35 + Math.random() * 0.75,
          base: 0.25 + Math.random() * 0.6,
          speed: 0.4 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
        }
      })
    }

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height)
      const t = now / 1000

      for (const s of stars) {
        const twinkle = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(t * s.speed + s.phase)
        const fade = 1 - Math.min(1, s.y / (height * 0.9))
        const alpha = s.base * twinkle * (0.35 + 0.65 * fade)
        ctx.beginPath()
        ctx.fillStyle = `rgba(248, 240, 222, ${alpha})`
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
        ctx.fill()
        if (s.r > 1.3) {
          // A faint cross-glint on the brightest stars
          ctx.fillStyle = `rgba(248, 240, 222, ${alpha * 0.25})`
          ctx.fillRect(s.x - s.r * 3, s.y - 0.25, s.r * 6, 0.5)
          ctx.fillRect(s.x - 0.25, s.y - s.r * 3, 0.5, s.r * 6)
        }
      }

      if (!reduceMotion) {
        if (!meteor && now > nextMeteorAt) {
          meteor = {
            x: width * (0.35 + Math.random() * 0.6),
            y: height * Math.random() * 0.25,
            vx: -(6 + Math.random() * 4),
            vy: 2.2 + Math.random() * 1.6,
            life: 1,
          }
        }
        if (meteor) {
          const m = meteor
          const tail = 16
          const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail)
          grad.addColorStop(0, `rgba(255, 236, 200, ${0.9 * m.life})`)
          grad.addColorStop(1, "rgba(255, 236, 200, 0)")
          ctx.strokeStyle = grad
          ctx.lineWidth = 1.4
          ctx.beginPath()
          ctx.moveTo(m.x, m.y)
          ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail)
          ctx.stroke()
          m.x += m.vx
          m.y += m.vy
          m.life -= 0.012
          if (m.life <= 0 || m.x < -50 || m.y > height * 0.7) {
            meteor = null
            nextMeteorAt = now + 5000 + Math.random() * 7000
          }
        }
      }
    }

    const loop = (now: number) => {
      if (visible && !document.hidden) draw(now)
      frame = requestAnimationFrame(loop)
    }

    resize()
    if (reduceMotion) {
      draw(0)
    } else {
      frame = requestAnimationFrame(loop)
    }

    const ro = new ResizeObserver(() => {
      resize()
      if (reduceMotion) draw(0)
    })
    ro.observe(canvas)

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    })
    io.observe(canvas)

    return () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      io.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />
}
