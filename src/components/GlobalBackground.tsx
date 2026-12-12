import SyntaxSquall from "./DepthCodeStream"

export default function GlobalBackground() {
  return (
    <div
      aria-hidden="true"
      data-global-background="depth-code-stream"
      className="pointer-events-none fixed inset-0 z-0 h-[100dvh] min-h-screen w-screen min-w-[100vw] overflow-hidden bg-[#020203]"
    >
      <SyntaxSquall
        globalPointer={true}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          aspectRatio: "auto",
        }}
      />
      {/* Gentle edge scrim preserves vivid code streams in the viewport while easing contrast near chrome */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#060608]/30 via-transparent to-[#060608]/35"
      />
    </div>
  )
}
