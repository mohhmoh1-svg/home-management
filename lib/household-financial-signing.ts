import "server-only";
import {
  createHash,
  createHmac,
  randomUUID
} from "node:crypto";

import {
  requireHouseholdFinancialAccess
} from "./household-financial-access";

export async function signHouseholdFinancialOperation(
  operationCode: string,
  payload: unknown
) {
  if (!/^[a-z][a-z0-9_]{2,79}$/.test(operationCode)) {
    throw new Error("Invalid financial operation");
  }

  const key = process.env.HOUSEHOLD_SIGNING_KEY;

  if (!key || !/^[0-9a-f]{64}$/.test(key)) {
    throw new Error("Financial signing configuration invalid");
  }

  const payloadText = JSON.stringify(payload);

  if (
    typeof payloadText !== "string" ||
    Buffer.byteLength(payloadText, "utf8") > 1048576
  ) {
    throw new Error("Invalid financial payload");
  }

  const identity = await requireHouseholdFinancialAccess();

  const actorId = identity.actorId.toLowerCase();
  const requestId = randomUUID();

  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + 60;

  const payloadHash = createHash("sha256")
    .update(payloadText, "utf8")
    .digest("hex");

  const message = [
    "household-finance-v1",
    "odopxmpskhssakkesunk",
    requestId,
    actorId,
    operationCode,
    payloadHash,
    issuedAt,
    expiresAt
  ].join("|");

  const signature = createHmac(
    "sha256",
    Buffer.from(key, "hex")
  )
    .update(message, "utf8")
    .digest("hex");

  return Object.freeze({
    requestId,
    actorId,
    operationCode,
    payload: payloadText,
    issuedAt,
    expiresAt,
    signature
  });
}
