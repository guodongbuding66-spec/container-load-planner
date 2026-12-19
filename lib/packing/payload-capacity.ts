/**
 * Kg are already in the engine's canonical unit. Interpret each input number's
 * shortest round-tripping decimal (Number.toString), not its binary
 * approximation and not its locale-dependent displayed precision.
 */
type Decimal = { n: bigint; e: number };
type MassTerm = number | readonly [massKg: number, multiplier: number];
type MassExpression = number | readonly MassTerm[];
const ZERO = BigInt(0), TEN = BigInt(10);

function decimal(value: number): Decimal {
  const [mantissa, power = "0"] = String(value).split("e");
  const [integer, fraction = ""] = mantissa.split(".");
  return { n: BigInt(integer + fraction), e: Number(power) - fraction.length };
}

function term(value: MassTerm): Decimal {
  if (typeof value === "number") return decimal(value);
  const a = decimal(value[0]), b = decimal(value[1]);
  return { n: a.n * b.n, e: a.e + b.e };
}

function finite(value: MassExpression): boolean {
  return typeof value === "number" ? Number.isFinite(value) :
    value.every(v => typeof v === "number" ? Number.isFinite(v) : v.every(Number.isFinite));
}

function sum(value: MassExpression): Decimal {
  if (typeof value === "number") return decimal(value);
  const terms = value.map(term);
  const e = terms.reduce((minimum, t) => Math.min(minimum, t.e), 0);
  return { n: terms.reduce((total, t) => total + t.n * (TEN ** BigInt(t.e - e)), ZERO), e };
}

/**
 * Floor a payload quotient without adding a mass epsilon. wholeUnits
 * converts a whole order's gross mass to an average unit mass without rounding
 * the average first. Caller handles the zero-mass (unconstrained) case.
 */
export function payloadCapacity(limit: MassExpression, mass: MassExpression, wholeUnits = 1): number {
  if (!finite(limit) || !finite(mass)) return 0;
  const a = sum(limit), b = sum(mass);
  if (a.n <= ZERO || b.n <= ZERO || !Number.isSafeInteger(wholeUnits) || wholeUnits <= 0) return 0;
  const e = Math.min(a.e, b.e);
  const q = a.n * BigInt(wholeUnits) * (TEN ** BigInt(a.e - e)) / (b.n * (TEN ** BigInt(b.e - e)));
  return Number(q > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : q);
}


/** All operands in one exact integer unit, for bounded incremental checks. */
export function scaledPayloadMasses(masses: readonly number[]): bigint[] | undefined {
  if (!masses.every(kg => Number.isFinite(kg) && kg >= 0)) return;
  const parts = masses.map(decimal);
  const e = parts.reduce((minimum, p) => Math.min(minimum,p.e), 0);
  return parts.map(p => p.n * (TEN ** BigInt(p.e-e)));
}

/** Strict mass comparison, independent of coordinate/bearing tolerances. */
export function payloadExceeds(mass: MassExpression, capacity: number): boolean {
  if (!finite(mass) || !Number.isFinite(capacity)) return true;
  const a=sum(mass), b=decimal(capacity), e=Math.min(a.e,b.e);
  return a.n*(TEN**BigInt(a.e-e)) > b.n*(TEN**BigInt(b.e-e));
}
/** Convert a canonical decimal expression back to a Number once, for display. */
export function payloadMass(mass: MassExpression): number {
  if (!finite(mass)) return Number.NaN;
  const {n,e} = sum(mass);
  return Number(String(n) + "e" + e);
}
