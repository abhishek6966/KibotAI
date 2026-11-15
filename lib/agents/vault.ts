export type VaultView = { name: string; hint: string };

/** The model sees asset names only. Ciphertext and the secret stay out of the prompt. */
export function assetsForModel(assets: { name: string; secret?: string; ciphertext?: string }[]): VaultView[] {
  return assets.map((asset) => ({ name: asset.name, hint: "stored" }));
}

export function promptLeaksSecret(prompt: string, secrets: string[]) {
  return secrets.some((secret) => secret.length > 0 && prompt.includes(secret));
}
