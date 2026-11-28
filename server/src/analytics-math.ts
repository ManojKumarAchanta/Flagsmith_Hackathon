export interface ProportionResult {
  difference: number | null
  zScore: number | null
  pValue: number | null
  confidenceInterval: [number, number] | null
}

function normalTwoSidedP(value: number): number {
  const absolute = Math.abs(value)
  const t = 1 / (1 + 0.2316419 * absolute)
  const density = Math.exp(-absolute * absolute / 2) / Math.sqrt(2 * Math.PI)
  const tail = density * t * (
    0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))
  )
  return Math.min(1, Math.max(0, 2 * tail))
}

function logGamma(value: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.507343278686905, -0.13857109526572012,
    9.984369578019572e-6, 1.5056327351493116e-7,
  ]
  if (value < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * value)) - logGamma(1 - value)
  const shifted = value - 1
  let sum = 0.9999999999998099
  coefficients.forEach((coefficient, index) => {
    sum += coefficient / (shifted + index + 1)
  })
  const base = shifted + coefficients.length - 0.5
  return 0.9189385332046727 + (shifted + 0.5) * Math.log(base) - base + Math.log(sum)
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 200
  const epsilon = 3e-14
  const tiny = 1e-300
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - qab * x / qap
  if (Math.abs(d) < tiny) d = tiny
  d = 1 / d
  let h = d
  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const m2 = 2 * iteration
    let aa = iteration * (b - iteration) * x / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    h *= d * c
    aa = -(a + iteration) * (qab + iteration) * x / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < tiny) d = tiny
    c = 1 + aa / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < epsilon) break
  }
  return h
}

function regularizedBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const factor = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x),
  )
  if (x < (a + 1) / (a + b + 2)) return factor * betaContinuedFraction(a, b, x) / a
  return 1 - factor * betaContinuedFraction(b, a, 1 - x) / b
}

function studentTwoSidedP(value: number, degreesOfFreedom: number): number {
  if (degreesOfFreedom <= 0) return 1
  return regularizedBeta(
    degreesOfFreedom / (degreesOfFreedom + value * value),
    degreesOfFreedom / 2,
    0.5,
  )
}

const tCritical95 = (degreesOfFreedom: number): number => {
  const z = 1.959963984540054
  const df = Math.max(degreesOfFreedom, 1)
  return z + (z ** 3 + z) / (4 * df)
    + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2)
}

export function twoProportionTest(
  firstSuccesses: number,
  firstTotal: number,
  secondSuccesses: number,
  secondTotal: number,
): ProportionResult {
  if (firstTotal <= 0 || secondTotal <= 0) {
    return { difference: null, zScore: null, pValue: null, confidenceInterval: null }
  }
  const firstRate = firstSuccesses / firstTotal
  const secondRate = secondSuccesses / secondTotal
  const difference = firstRate - secondRate
  const pooled = (firstSuccesses + secondSuccesses) / (firstTotal + secondTotal)
  const standardError = Math.sqrt(pooled * (1 - pooled) * (1 / firstTotal + 1 / secondTotal))
  const zScore = standardError === 0 ? null : difference / standardError
  const confidenceError = 1.96 * Math.sqrt(
    firstRate * (1 - firstRate) / firstTotal + secondRate * (1 - secondRate) / secondTotal,
  )
  return {
    difference,
    zScore,
    pValue: zScore === null ? null : normalTwoSidedP(zScore),
    confidenceInterval: [difference - confidenceError, difference + confidenceError],
  }
}

export interface MeanResult {
  difference: number | null
  tScore: number | null
  degreesOfFreedom: number | null
  pValue: number | null
  confidenceInterval: [number, number] | null
}

export function welchTest(
  firstMean: number,
  firstVariance: number,
  firstCount: number,
  secondMean: number,
  secondVariance: number,
  secondCount: number,
): MeanResult {
  if (firstCount < 1 || secondCount < 1) {
    return { difference: null, tScore: null, degreesOfFreedom: null, pValue: null, confidenceInterval: null }
  }
  const difference = firstMean - secondMean
  const firstPart = firstVariance / firstCount
  const secondPart = secondVariance / secondCount
  const standardError = Math.sqrt(firstPart + secondPart)
  const denominator = firstPart ** 2 / Math.max(firstCount - 1, 1)
    + secondPart ** 2 / Math.max(secondCount - 1, 1)
  const degreesOfFreedom = denominator === 0 ? 0 : (firstPart + secondPart) ** 2 / denominator
  const tScore = standardError === 0 ? null : difference / standardError
  return {
    difference,
    tScore,
    degreesOfFreedom,
    pValue: tScore === null ? null : studentTwoSidedP(tScore, degreesOfFreedom),
    confidenceInterval: [
      difference - tCritical95(degreesOfFreedom) * standardError,
      difference + tCritical95(degreesOfFreedom) * standardError,
    ],
  }
}
