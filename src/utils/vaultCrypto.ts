/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Cifrado autenticado del lado del cliente (AES-256-GCM + PBKDF2-SHA256)
 * para la bóveda privada de credenciales del Administrador.
 * Las contraseñas nunca se almacenan en texto plano ni la clave maestra se persiste en disco o nube.
 */

const PBKDF2_ITERATIONS = 210_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedVaultPayload {
  salt: string;
  iv: string;
  ciphertext: string;
}

export async function encryptVaultPassword(
  plaintext: string,
  masterPassphrase: string
): Promise<EncryptedVaultPayload> {
  if (!masterPassphrase || masterPassphrase.length < 4) {
    throw new Error('La clave maestra de bóveda debe tener al menos 4 caracteres.');
  }
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const key = await deriveAesKey(masterPassphrase, salt);
  const encoded = new TextEncoder().encode(plaintext);
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    encoded
  );

  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptVaultPassword(
  payload: EncryptedVaultPayload,
  masterPassphrase: string
): Promise<string> {
  if (!masterPassphrase) {
    throw new Error('Ingrese su clave maestra de bóveda.');
  }
  const salt = base64ToBytes(payload.salt);
  const iv = base64ToBytes(payload.iv);
  const ciphertext = base64ToBytes(payload.ciphertext);

  const key = await deriveAesKey(masterPassphrase, salt);
  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(decryptedBuffer);
}
