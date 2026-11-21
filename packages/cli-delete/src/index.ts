// WP-08 Owner-side Ed25519 CLI signer for Path 1 Lead Deletion (ops-inbox).
import { canonicalCommandMessage, type SignedDeletionCommand } from '../../core-ts/src/index.ts';

function toB64u(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export async function generateOwnerKeyPair(): Promise<{ privateKey: CryptoKey; publicKeySpkiB64u: string }> {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey));
  return { privateKey: pair.privateKey, publicKeySpkiB64u: toB64u(spki) };
}

export async function signOpsInboxCommand(
  cmd: Omit<SignedDeletionCommand, 'signatureB64u'>,
  privateKey: CryptoKey
): Promise<SignedDeletionCommand> {
  const msg = canonicalCommandMessage(cmd);
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', privateKey, msg.buffer as ArrayBuffer));
  return { ...cmd, signatureB64u: toB64u(sig) };
}
