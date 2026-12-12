import FieldSoftBlurred from "./FieldSoftBlurred"

export default function VaultBackground() {
  return (
    <div
      aria-hidden="true"
      data-vault-background="field-soft-blurred"
      className="pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full overflow-hidden bg-[#010101]"
    >
      <FieldSoftBlurred
        globalPointer={true}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
        }}
      />
      {/* Subtle dark veil preserves red, blue, teal & violet fluted glass glow while ensuring crisp UI contrast */}
      <div className="pointer-events-none absolute inset-0 bg-[#040509]/26" />
    </div>
  )
}
