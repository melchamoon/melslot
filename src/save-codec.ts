import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { bytesToHex, hexToBytes } from "@noble/ciphers/utils.js";

// Shared by installations so files can move between devices, including offline.
// These client-side keys deter casual editing, but can be extracted from the app.
const productionKey = hexToBytes(
  "403a55802b2dbd60f9d5ff1b4a894c284eb97038b8e519e212cd96ff4dfaaeac",
);
const localKey = hexToBytes(
  "b5cd6f4df1ca99d4ef3e2ce5166040aa1ce77ddad6e21a94af0a62ba9446dafc",
);
const version = 3;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
type Purpose = "save" | "transfer";

function header(purpose: Purpose, local: boolean) {
  return { format: local ? "melslot-local" : "melslot", version, purpose };
}

export function sealRecord(raw: string, purpose: Purpose, local: boolean) {
  const metadata = header(purpose, local);
  const nonce = crypto.getRandomValues(new Uint8Array(24));
  const cipher = xchacha20poly1305(
    local ? localKey : productionKey,
    nonce,
    encoder.encode(JSON.stringify(metadata)),
  );
  return JSON.stringify({
    ...metadata,
    nonce: bytesToHex(nonce),
    ciphertext: bytesToHex(cipher.encrypt(encoder.encode(raw))),
  });
}

export function openRecord(raw: string, purpose: Purpose, allowLocal: boolean) {
  const file = JSON.parse(raw);
  if (
    !file ||
    (file.format !== "melslot" &&
      (!allowLocal || file.format !== "melslot-local")) ||
    file.version !== version ||
    file.purpose !== purpose ||
    typeof file.nonce !== "string" ||
    typeof file.ciphertext !== "string" ||
    Object.keys(file).length !== 5
  )
    throw Error("invalid save format");
  const local = file.format === "melslot-local";
  const cipher = xchacha20poly1305(
    local ? localKey : productionKey,
    hexToBytes(file.nonce),
    encoder.encode(JSON.stringify(header(purpose, local))),
  );
  return decoder.decode(cipher.decrypt(hexToBytes(file.ciphertext)));
}
