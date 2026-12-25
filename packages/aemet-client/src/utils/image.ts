const SIGNATURES: ReadonlyArray<{ type: string; bytes: readonly number[] }> = [
  { type: "image/gif", bytes: [0x47, 0x49, 0x46, 0x38] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
];

export function imageContentType(bytes: Uint8Array): string | undefined {
  return SIGNATURES.find((s) => s.bytes.every((byte, i) => bytes[i] === byte))?.type;
}
