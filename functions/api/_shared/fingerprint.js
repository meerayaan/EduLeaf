
export async function fingerprint(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);

  return Array.from(
    new Uint8Array(digest),
    b => b.toString(16).padStart(2, '0')
  ).join('');
}

export function duplicateError(error) {
  return /UNIQUE constraint failed:\s*submissions\.batch,\s*submissions\.semester,\s*submissions\.category,\s*submissions\.subject,\s*submissions\.material_type,\s*submissions\.file_hash/i.test(
    String(error?.message || error)
  );
}
