import type { MouseEvent } from "react"
import ParticleText from "../components/ParticleText"
import HomeFilmReel from "../components/HomeFilmReel"
import LandingHero from "../components/LandingHero"
import { useRouter } from "../lib/router"

export default function LandingPage() {
  const { navigate } = useRouter()

  const handleDiscoverClick = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    navigate("/discover")
  }

  return (
    <main className="min-h-screen bg-transparent text-[#F5F5F7]">
      <LandingHero />

      <section
        id="about"
        aria-labelledby="about-heading"
        className="border-t border-white/[0.1] bg-[#060608]/68 px-5 py-20 backdrop-blur-[4px] sm:px-8 sm:py-28"
      >
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-12 md:gap-12">
          <div className="md:col-span-5">
            <h2
              id="about-heading"
              className="cine-headline font-display text-3xl font-medium tracking-[-0.01em] text-[#F5F5F7] sm:text-4xl"
            >
              Cinema found through quiet attention.
            </h2>
          </div>

          <div className="space-y-5 md:col-span-7">
            <p className="font-sans text-sm leading-7 tracking-[0.01em] text-[#D4D4DC] sm:text-base sm:leading-7">
              CINEVERSE is built for people who care about how a film makes them feel rather than chasing endless algorithmic feeds. Every recommendation begins with tone, pacing, visual atmosphere, and the emotional resonance you are seeking tonight.
            </p>
            <p className="font-sans text-sm leading-7 tracking-[0.01em] text-[#A1A1AA] sm:text-base sm:leading-7">
              Explore live cinema through AI Movie DNA, MoodSync, Describe It natural-language curation, real-time GroupSync voting rooms, Scene Hunter, and Cinematic Universe constellations — protected by Twist Guard spoiler shields.
            </p>
            <div className="flex flex-wrap gap-6 pt-2">
              <a
                href="/discover"
                onClick={handleDiscoverClick}
                className="inline-flex min-h-[40px] items-center border-b border-white/30 pb-1 font-sans text-xs font-medium tracking-[0.18em] text-[#F5F5F7] transition-colors duration-200 hover:border-white whitespace-nowrap"
              >
                OPEN DISCOVERY
              </a>
              <a
                href="/dna"
                onClick={(e) => {
                  e.preventDefault()
                  navigate("/dna")
                }}
                className="inline-flex min-h-[40px] items-center border-b border-white/20 pb-1 font-sans text-xs font-medium tracking-[0.18em] text-[#D4D4DC] transition-colors duration-200 hover:border-white hover:text-white whitespace-nowrap"
              >
                BUILD MOVIE DNA
              </a>
              <a
                href="/mood"
                onClick={(e) => {
                  e.preventDefault()
                  navigate("/mood")
                }}
                className="inline-flex min-h-[40px] items-center border-b border-white/20 pb-1 font-sans text-xs font-medium tracking-[0.18em] text-[#D4D4DC] transition-colors duration-200 hover:border-white hover:text-white whitespace-nowrap"
              >
                LAUNCH MOODSYNC
              </a>
            </div>
          </div>
        </div>
      </section>

      <HomeFilmReel />

      <section
        aria-labelledby="cineverse-wordmark"
        className="overflow-hidden border-t border-white/[0.08] bg-[#050609]/80 px-4 py-8 backdrop-blur-sm sm:px-8 sm:py-10"
      >
        <h2 id="cineverse-wordmark" className="sr-only">
          CINIVERSE
        </h2>
        <div className="mx-auto h-[clamp(180px,28vw,320px)] max-w-7xl">
          <ParticleText
            text="CINIVERSE"
            colors={["#FFFFFF", "#F9731A", "#7DD3FC"]}
            mode="onEnter"
            replay={false}
            position="middle"
            particleSize={10}
            particleCount={28}
            mouseEnabled
            mouseRadius={105}
            mouseForce={18}
            fontSize={260}
            autoFit
            transition={{ type: "tween", duration: 1.8, ease: "easeOut" }}
            style={{ minWidth: 0, minHeight: 0 }}
          />
        </div>
      </section>

      <footer className="border-t border-white/[0.08] bg-[#060608]/62 px-5 py-8 backdrop-blur-[4px] sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <span className="font-sans text-xs font-semibold tracking-[0.24em] text-[#A1A1AA]">
            CINEVERSE
          </span>
          <p className="font-sans text-xs text-[#A1A1AA]">
            Every story begins with a discovery.
          </p>
        </div>
      </footer>
    </main>
  )
}
