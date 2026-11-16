import { createHmac, timingSafeEqual } from "node:crypto";

// Stripe-style wire format, used only for this independent local simulator.
export function signPayload(
  rawBody,
  secret,
  timestamp = Math.floor(Date.now() / 1000),
) {
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

export function verifyEvent(
  rawBody,
  header,
  secret,
  tolerance = 300,
  now = Math.floor(Date.now() / 1000),
) {
  if (!Buffer.isBuffer(rawBody) && typeof rawBody !== "string")
    throw new Error(
      "Webhook verification requires the raw body, before JSON parsing.",
    );
  if (typeof header !== "string")
    throw new Error("Missing Stripe-Signature header.");
  const values = header.split(",").map((value) => value.trim().split("="));
  const timestamp = Number(values.find(([key]) => key === "t")?.[1]);
  if (!Number.isSafeInteger(timestamp) || Math.abs(now - timestamp) > tolerance)
    throw new Error("Webhook timestamp is invalid or too old.");
  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`)
    .digest();
  const valid = values.some(([key, hex]) => {
    if (key !== "v1" || !/^[a-f0-9]{64}$/i.test(hex || "")) return false;
    return timingSafeEqual(Buffer.from(hex, "hex"), expected);
  });
  if (!valid) throw new Error("Webhook signature verification failed.");
  return JSON.parse(rawBody.toString());
}
