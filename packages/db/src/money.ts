// Convert before multiplication so large intermediate products stay exact.
export function multiplyDivide(amount: number, multiplier: number, divisor: number, round: "down" | "half-up" = "down") {
  const denominator = BigInt(divisor);
  const numerator = BigInt(amount) * BigInt(multiplier);
  const offset = round === "half-up" ? denominator / 2n : 0n;
  return Number((numerator + offset) / denominator);
}
