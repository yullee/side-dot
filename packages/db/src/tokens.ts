import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

let keys: Map<number, Buffer> | undefined;

// Parses "1:<base64>,2:<base64>"; never include a key in an error message
function parseKeys(value: string | undefined): Map<number, Buffer> {
  if (!value) throw new Error("TOKEN_ENCRYPTION_KEYS is not set");

  const parsed = new Map<number, Buffer>();
  for (const [index, entry] of value.split(",").entries()) {
    const [rawVersion, rawKey, ...rest] = entry.trim().split(":");
    const version = Number(rawVersion);
    if (!Number.isInteger(version) || version < 1 || !rawKey || rest.length) {
      throw new Error(`TOKEN_ENCRYPTION_KEYS: entry ${index + 1} is invalid`);
    }

    const key = Buffer.from(rawKey, "base64");
    if (key.length !== KEY_LENGTH) {
      throw new Error(`TOKEN_ENCRYPTION_KEYS: key ${version} must be 32 bytes`);
    }
    if (parsed.has(version)) {
      throw new Error(`TOKEN_ENCRYPTION_KEYS: duplicate version ${version}`);
    }
    parsed.set(version, key);
  }

  return parsed;
}

function getKeys(): Map<number, Buffer> {
  keys ??= parseKeys(process.env.TOKEN_ENCRYPTION_KEYS);
  return keys;
}

function getKey(version: number): Buffer {
  const key = getKeys().get(version);
  if (!key) throw new Error(`no token encryption key for version ${version}`);
  return key;
}

export function currentKeyVersion(): number {
  return Math.max(...getKeys().keys());
}

// Returns iv | auth tag | ciphertext in one buffer
export function encryptToken(token: string, version: number): Buffer {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(version), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

export function decryptToken(data: Buffer, version: number): string {
  const iv = data.subarray(0, IV_LENGTH);
  const tag = data.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
  const ciphertext = data.subarray(IV_LENGTH + TAG_LENGTH);

  // Enforce the full 16-byte tag
  const decipher = createDecipheriv(ALGORITHM, getKey(version), iv, {
    authTagLength: TAG_LENGTH,
  });
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}
