import { useEffect, useState, type MouseEvent } from "react"
import SleepyCube from "./SleepyCube"
import UmberFlute from "./UmberFlute"
import { useRouter } from "../lib/router"

interface ViewportPreset {
  cubeSize: number
  placementX: number
  placementY: number
  cellSize: number
}

function getViewportPreset(width: number): ViewportPreset {
  if (width < 640) {
    return { cubeSize: 148, placementX: 0, placementY: 0, cellSize: 30 }
  }
  if (width < 1024) {
    return { cubeSize: 120, placementX: 0, placementY: 0, cellSize: 32 }
  }
  return { cubeSize: 102, placementX: 23, placementY: 1, cellSize: 32 }
}

export default function LandingHero() {
  const { navigate } = useRouter()
  const [preset, setPreset] = useState<ViewportPreset>(() =>
    typeof window !== "undefined"
      ? getViewportPreset(window.innerWidth)
      : { cubeSize: 102, placementX: 23, placementY: 1, cellSize: 32 }
  )

  useEffect(() => {
    const onResize = () => {
      const next = getViewportPreset(window.innerWidth)
      setPreset((prev) =>
        prev.cubeSize === next.cubeSize &&
        prev.placementX === next.placementX &&
        prev.placementY === next.placementY &&
        prev.cellSize === next.cellSize
          ? prev
          : next
      )
    }
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  const handleEnter = (e: MouseEvent<HTMLElement>) => {
    e.preventDefault()
    navigate("/discover")
  }

  return (
    <section
      aria-label="CINEVERSE Hero"
      className="relative flex min-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-transparent pt-16 pb-6 lg:block lg:h-[100dvh] lg:min-h-[640px] lg:pt-0 lg:pb-0"
    >
      {/* Subtle ambient cinema lighting behind the glass cube */}
      <div aria-hidden="true" className="cine-ambient-stage pointer-events-none absolute inset-0 z-0" />

      {/* Dedicated WebGL2 SleepyCube stage: stacked top on mobile/tablet, full-bleed right-shifted on desktop */}
      <div className="relative z-10 h-[43dvh] min-h-[260px] w-full shrink-0 lg:absolute lg:inset-0 lg:h-full">
        <SleepyCube
          background="transparent"
          glyphColor="#DCDCDC"
          faceColor="#FFFFFF"
          cubeSize={preset.cubeSize}
          cellSize={preset.cellSize}
          placement={{ x: preset.placementX, y: preset.placementY, angle: 0, tilt: 0 }}
          sleep={true}
          autoplay={false}
          style={{ width: "100%", height: "100%", aspectRatio: "auto" }}
        />
      </div>

      {/* Subtle edge vignette to frame the stage cleanly */}
      <div aria-hidden="true" className="cine-hero-vignette pointer-events-none absolute inset-0 z-10" />

      {/* Foreground editorial copy and primary CTA: below cube on mobile/tablet, cleanly left on desktop */}
      <div className="relative z-20 mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-5 pt-2 text-center sm:px-8 lg:pointer-events-none lg:h-full lg:max-w-[1360px] lg:items-start lg:px-12 lg:pt-14 lg:text-left">
        <div className="flex w-full flex-col items-center lg:w-[46%] lg:max-w-[540px] lg:items-start">
          <h1 className="cine-headline font-display text-[clamp(2.25rem,4.3vw,3.95rem)] font-medium leading-[1.06] tracking-[-0.015em] text-[#F5F5F7] drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)]">
            Every story begins with a discovery.
          </h1>
          <p className="mt-3.5 max-w-lg font-sans text-sm leading-relaxed tracking-[0.01em] text-[#C4C4CC] drop-shadow-[0_1px_12px_rgba(0,0,0,0.75)] sm:mt-4 sm:text-base">
            Discover films that understand your taste, your mood, and the stories you love.
          </p>

          <div className="pointer-events-auto mt-5 h-[84px] w-[276px] sm:mt-6 sm:h-[92px] sm:w-[304px] lg:-ml-4">
            <UmberFlute
              label="ENTER CINEVERSE"
              link="/discover"
              onClick={handleEnter}
              background="transparent"
              textColor="#F5F5F7"
              reeds={7}
              buttonWidth={1720}
              buttonHeight={400}
              radius={200}
              speed={3.8}
              font={{
                fontFamily: "Plus Jakarta Sans",
                fontWeight: 600,
                fontSize: 96,
                letterSpacing: "0.14em",
              }}
              style={{ width: "100%", height: "100%", aspectRatio: "auto" }}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
