/**
 * OmniCura Cost Calculator
 * Pure function for estimating patient out-of-pocket cost.
 * Uses only synthetic data. Estimate, not a guarantee.
 */

/**
 * Estimate out-of-pocket cost for a visit.
 * Supports in-network, out-of-network, and self-pay.
 *
 * Out-of-network assumptions (synthetic demo):
 * - Higher coinsurance (default 40% if not specified)
 * - Separate higher deductible (default 2× in-network deductible)
 * - No out-of-pocket maximum protection
 *
 * Self-pay: full base visit cost.
 */
export function estimateOOP(insurance, visitCost, options = {}) {
  if (!insurance || visitCost == null || visitCost < 0) {
    return { low: 0, high: 0, exact: 0, breakdown: 'Invalid inputs' };
  }

  const networkStatus = options.networkStatus || insurance.networkStatus || 'in-network';
  const isSelfPay = insurance.provider === 'Self-pay (no insurance)' || insurance.planType === 'Self-pay';
  const isOON = networkStatus === 'out-of-network' && !isSelfPay;

  if (isSelfPay) {
    const exact = Math.round(visitCost);
    return {
      low: Math.round(exact * 0.95),
      high: Math.round(exact * 1.05),
      exact,
      breakdown: `Self-pay: full synthetic visit cost of $${exact}. Estimate, not a guarantee.`
    };
  }

  // Adjust parameters for out-of-network
  let deductible = insurance.deductible || 0;
  let deductibleMet = insurance.deductibleMet || 0;
  let coinsurance = insurance.coinsurance || 0;
  let copay = insurance.copay || 0;
  let oopMax = insurance.oopMax;
  let amountSpent = insurance.amountSpent || 0;
  let planType = insurance.planType || 'PPO';

  if (isOON) {
    deductible = Math.round(deductible * 2) || 3000; // separate higher deductible
    deductibleMet = Math.min(deductibleMet, deductible * 0.3); // assume less applied to OON
    coinsurance = Math.max(coinsurance, 40);
    copay = 0; // typically no copay OON
    oopMax = Infinity; // no OOP max protection
    planType = 'HDHP'; // force deductible path
  }

  const remainingDeductible = Math.max(0, deductible - deductibleMet);
  const remainingOOP = oopMax === Infinity ? Infinity : Math.max(0, (oopMax || Infinity) - amountSpent);

  let patientPays = 0;
  let breakdown = '';

  const useDeductiblePath = planType === 'HDHP' || !copay || copay === 0 || isOON;

  if (useDeductiblePath) {
    const deductiblePortion = Math.min(visitCost, remainingDeductible);
    const afterDeductible = Math.max(0, visitCost - deductiblePortion);
    const coinsurancePortion = afterDeductible * (coinsurance / 100);
    patientPays = deductiblePortion + coinsurancePortion;
    breakdown = isOON
      ? `Out-of-network: higher deductible ($${deductible}) with $${remainingDeductible.toFixed(0)} remaining applied ($${deductiblePortion.toFixed(0)}), then ${coinsurance}% coinsurance on remainder ($${coinsurancePortion.toFixed(0)}). No OOP max protection.`
      : `Deductible remaining $${remainingDeductible.toFixed(0)} applied ($${deductiblePortion.toFixed(0)}), then ${coinsurance}% coinsurance on remainder ($${coinsurancePortion.toFixed(0)})`;
  } else {
    patientPays = copay;
    breakdown = `Copay of $${copay}`;
  }

  // Cap at remaining OOP only for in-network
  if (!isOON && remainingOOP !== Infinity) {
    const capped = Math.min(patientPays, remainingOOP);
    if (capped < patientPays) {
      breakdown += `. Capped by remaining OOP max ($${remainingOOP.toFixed(0)})`;
      patientPays = capped;
    }
  }

  const low = Math.max(0, Math.round(patientPays * 0.92));
  const high = Math.round(patientPays * 1.08);
  const exact = Math.round(patientPays);

  return {
    low,
    high,
    exact,
    breakdown: breakdown || 'Estimate calculated'
  };
}

export function estimateWithCancellationRisk(insurance, visitCost, cancellationFee, options = {}) {
  const base = estimateOOP(insurance, visitCost, options);
  const withFee = {
    ...base,
    low: base.low + (cancellationFee || 0),
    high: base.high + (cancellationFee || 0),
    exact: base.exact + (cancellationFee || 0),
    breakdown: base.breakdown + ` + potential cancellation fee of $${cancellationFee || 0}`
  };
  return { base, withFee };
}
