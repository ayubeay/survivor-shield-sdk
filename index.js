'use strict';

var DEFAULT_BASE = 'https://survivor-oracle-production.up.railway.app';

/**
 * Create a Shield Router client.
 *
 * @param {Object} opts
 * @param {string} opts.apiKey - Your Shield Router API key
 * @param {string} [opts.baseUrl] - Oracle base URL (default: production)
 * @param {string} [opts.routerProgramId] - Default router program ID
 * @param {number} [opts.timeoutMs] - Request timeout in ms (default: 10000)
 * @returns {ShieldClient}
 */
function createShield(opts) {
  if (!opts || !opts.apiKey) throw new Error('@survivor/shield: apiKey is required');

  var apiKey = opts.apiKey;
  var baseUrl = (opts.baseUrl || DEFAULT_BASE).replace(/\/$/, '');
  var routerProgramId = opts.routerProgramId || 'Dw5bpnjUeY6XX9oCwqbDUTsAH3vAoSSszr98bfSpMcv';
  var timeoutMs = opts.timeoutMs || 10000;

  // ── Internal fetch helper ─────────────────────────────────────────────

  function request(method, path, body) {
    var url = baseUrl + path;
    var headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['x-api-key'] = apiKey;

    var controller;
    var signal;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      signal = controller.signal;
      setTimeout(function () { controller.abort(); }, timeoutMs);
    }

    var fetchOpts = { method: method, headers: headers };
    if (body) fetchOpts.body = JSON.stringify(body);
    if (signal) fetchOpts.signal = signal;

    return fetch(url, fetchOpts).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok) {
          var err = new Error(data.error || data.message || 'Shield Router error');
          err.status = res.status;
          err.body = data;
          throw err;
        }
        return data;
      });
    });
  }

  // ── Core: attest ──────────────────────────────────────────────────────

  /**
   * Request a signed attestation for a token mint.
   * Credits are charged automatically.
   *
   * @param {string} mint - Solana token mint address
   * @param {Object} [opts] - Override options
   * @param {string} [opts.routerProgramId] - Override default program ID
   * @returns {Promise<AttestResult>}
   */
  function attest(mint, attestOpts) {
    if (!mint) return Promise.reject(new Error('@survivor/shield: mint is required'));
    var programId = (attestOpts && attestOpts.routerProgramId) || routerProgramId;

    return request('POST', '/attest', {
      mint: mint,
      router_program_id: programId,
    }).then(function (data) {
      return {
        attestation: data.attestation,
        signature: data.signature,
        signer: data.signer,
        score: data.meta.score,
        riskLevel: data.meta.risk_level,
        decision: data.meta.policy.decision,
        limits: data.meta.policy.limits,
        reasonCodes: data.meta.policy.reason_codes,
        charged: data.meta.pricing.charged,
        creditsRemaining: data.meta.pricing.credits_remaining,
        regime: data.meta.pricing.regime,
        policyVersion: data.meta.policy.policy_version,
        raw: data,
      };
    });
  }

  // ── Convenience: attestAndGate ────────────────────────────────────────

  /**
   * Attest and gate execution in one call.
   * Returns { allow, challenge, deny } booleans + full attestation data.
   * Throws on DENY if opts.throwOnDeny is true.
   *
   * @param {Object} params
   * @param {string} params.mint - Token mint address
   * @param {number} [params.amountUsd] - Transaction amount for limit checks
   * @param {string} [params.routerProgramId] - Override program ID
   * @param {boolean} [params.throwOnDeny] - Throw error on DENY (default: false)
   * @returns {Promise<GateResult>}
   */
  function attestAndGate(params) {
    if (!params || !params.mint) return Promise.reject(new Error('@survivor/shield: mint is required'));

    return attest(params.mint, { routerProgramId: params.routerProgramId }).then(function (result) {
      var gate = {
        allow: result.decision === 'ALLOW',
        challenge: result.decision === 'CHALLENGE',
        deny: result.decision === 'DENY',
        decision: result.decision,
        score: result.score,
        riskLevel: result.riskLevel,
        limits: result.limits,
        reasonCodes: result.reasonCodes,
        charged: result.charged,
        creditsRemaining: result.creditsRemaining,
        attestation: result.attestation,
        signature: result.signature,
        signer: result.signer,
        raw: result.raw,
      };

      // Amount-based gating
      if (params.amountUsd && result.limits && result.limits.max_amount_usd) {
        if (params.amountUsd > result.limits.max_amount_usd) {
          gate.allow = false;
          gate.deny = true;
          gate.decision = 'DENY';
          gate.denyReason = 'amount_exceeds_limit: $' + params.amountUsd + ' > $' + result.limits.max_amount_usd;
        }
      }

      if (params.throwOnDeny && gate.deny) {
        var err = new Error('Shield Router DENY: ' + (gate.denyReason || result.reasonCodes.join(', ')));
        err.gate = gate;
        throw err;
      }

      return gate;
    });
  }

  // ── Quote (no charge) ────────────────────────────────────────────────

  /**
   * Get a preflight quote — simulates policy + cost without charging credits.
   *
   * @param {Object} params
   * @param {number} params.score - Token risk score (0-100)
   * @param {number} [params.tier] - Tier (default: 1)
   * @param {number} [params.amountUsd] - Transaction amount
   * @returns {Promise<QuoteResult>}
   */
  function quote(params) {
    if (!params || typeof params.score !== 'number') {
      return Promise.reject(new Error('@survivor/shield: score is required'));
    }
    return request('POST', '/rpe/quote', {
      score: params.score,
      tier: params.tier || 1,
      amount_usd: params.amountUsd || 0,
    });
  }

  // ── Account helpers ──────────────────────────────────────────────────

  function balance() {
    return request('GET', '/credits/balance');
  }

  function ledger() {
    return request('GET', '/credits/ledger');
  }

  function whoami() {
    return request('GET', '/whoami');
  }

  function pricing() {
    return request('GET', '/pricing');
  }

  function plans() {
    return request('GET', '/billing/plans');
  }

  function verify(attestationResponse) {
    return request('POST', '/attest/verify', attestationResponse);
  }

  // ── Public API ───────────────────────────────────────────────────────

  return {
    attest: attest,
    attestAndGate: attestAndGate,
    quote: quote,
    verify: verify,
    balance: balance,
    ledger: ledger,
    whoami: whoami,
    pricing: pricing,
    plans: plans,
  };
}

module.exports = { createShield: createShield };
