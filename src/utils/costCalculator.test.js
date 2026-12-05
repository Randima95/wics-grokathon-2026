/**
 * Unit tests for OmniCura cost calculator.
 * Run with: node --experimental-vm-modules src/utils/costCalculator.test.js
 */

import { estimateOOP } from './costCalculator.js';

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`);
  console.log(`PASS: ${message}`);
}

function runTests() {
  console.log('=== OmniCura Cost Calculator Tests ===\n');

  // 1. Copay-only
  {
    const insurance = {
      planType: 'PPO',
      deductible: 1000,
      deductibleMet: 1000,
      copay: 30,
      coinsurance: 20,
      oopMax: 5000,
      amountSpent: 1200
    };
    const result = estimateOOP(insurance, 180);
    assert(result.exact === 30, 'Copay-only: should return exactly the copay of $30');
    assert(result.breakdown.includes('Copay'), 'Copay-only: breakdown mentions copay');
  }

  // 2. Deductible not met
  {
    const insurance = {
      planType: 'HDHP',
      deductible: 3000,
      deductibleMet: 0,
      copay: 0,
      coinsurance: 20,
      oopMax: 6000,
      amountSpent: 0
    };
    const result = estimateOOP(insurance, 200);
    assert(result.exact === 200, 'Deductible not met: full visit cost ($200) applied to deductible');
  }

  // 3. Deductible partly met
  {
    const insurance = {
      planType: 'HDHP',
      deductible: 3000,
      deductibleMet: 2800,
      copay: 0,
      coinsurance: 20,
      oopMax: 6000,
      amountSpent: 2800
    };
    const result = estimateOOP(insurance, 250);
    assert(result.exact === 210, 'Deductible partly met: $200 to deductible + $10 coinsurance = $210');
  }

  // 4. Coinsurance only
  {
    const insurance = {
      planType: 'PPO',
      deductible: 1500,
      deductibleMet: 1500,
      copay: 0,
      coinsurance: 20,
      oopMax: 5000,
      amountSpent: 1500
    };
    const result = estimateOOP(insurance, 200);
    assert(result.exact === 40, 'Coinsurance: 20% of $200 = $40 after deductible met');
  }

  // 5. Out-of-pocket max reached
  {
    const insurance = {
      planType: 'PPO',
      deductible: 1000,
      deductibleMet: 1000,
      copay: 40,
      coinsurance: 10,
      oopMax: 4500,
      amountSpent: 4500
    };
    const result = estimateOOP(insurance, 200);
    assert(result.exact === 0, 'OOP max reached: patient pays $0');
  }

  // 6. Out-of-network
  {
    const insurance = {
      planType: 'PPO',
      deductible: 1000,
      deductibleMet: 1000,
      copay: 30,
      coinsurance: 20,
      oopMax: 5000,
      amountSpent: 1000,
      networkStatus: 'out-of-network'
    };
    const result = estimateOOP(insurance, 200, { networkStatus: 'out-of-network' });
    // OON: higher deductible, 40% coinsurance, no OOP cap
    assert(result.exact > 30, 'Out-of-network: cost higher than in-network copay');
    assert(result.breakdown.toLowerCase().includes('out-of-network'), 'Out-of-network: breakdown explains OON');
  }

  // 7. Self-pay
  {
    const insurance = {
      provider: 'Self-pay (no insurance)',
      planType: 'Self-pay'
    };
    const result = estimateOOP(insurance, 250);
    assert(result.exact === 250, 'Self-pay: full base visit cost');
    assert(result.breakdown.toLowerCase().includes('self-pay'), 'Self-pay: breakdown mentions self-pay');
  }

  console.log('\n=== All 7 tests passed ===');
}

if (typeof process !== 'undefined' && process.argv[1]?.includes('costCalculator.test')) {
  runTests();
}

export { runTests };
