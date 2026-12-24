/** Reads the first bytes of a file, because the name and type sent by a browser can be faked. */
export const detectFileType = (buffer: Buffer): string | null => {
  const startsWith = (...bytes: number[]) => bytes.every((byte, index) => buffer[index] === byte);

  if (startsWith(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buffer.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
};
