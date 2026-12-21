import test from 'node:test'
import assert from 'node:assert/strict'
import { makeClickToken, verifyClickToken } from './click-token.ts'

test('click-token: valid token verifies for matching jobId within time window', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0)
  const token = makeClickToken('job-123', now)

  assert.match(token, /^[0-9a-z]+\.[0-9a-f]{8}$/)
  assert.equal(verifyClickToken('job-123', token, now), true)
  assert.equal(verifyClickToken('job-123', token, now + 60 * 60 * 1000), true)
  assert.equal(verifyClickToken('job-123', token, now + 24 * 60 * 60 * 1000), true)
  assert.equal(verifyClickToken('job-123', token, now - 5 * 60 * 1000), true)
})

test('click-token: rejects missing, malformed, wrong-sig, wrong-jobId, expired, and future tokens', () => {
  const now = Date.UTC(2026, 11, 21, 12, 0, 0)
  const token = makeClickToken('job-123', now)
  const [ts, sig] = token.split('.')

  // Missing
  assert.equal(verifyClickToken('job-123', null, now), false)
  assert.equal(verifyClickToken('job-123', undefined, now), false)
  assert.equal(verifyClickToken('job-123', '', now), false)

  // Malformed
  assert.equal(verifyClickToken('job-123', 'not-a-token', now), false)
  assert.equal(verifyClickToken('job-123', `${ts}.short`, now), false)
  assert.equal(verifyClickToken('job-123', `${ts}.ZZZZZZZZ`, now), false)
  assert.equal(verifyClickToken('job-123', `${ts}.${sig}.extra`, now), false)

  // Wrong signature
  const badSig = sig[0] === '0' ? '1' + sig.slice(1) : '0' + sig.slice(1)
  assert.equal(verifyClickToken('job-123', `${ts}.${badSig}`, now), false)

  // Wrong jobId
  assert.equal(verifyClickToken('job-999', token, now), false)

  // Older than 24h
  assert.equal(verifyClickToken('job-123', token, now + 24 * 60 * 60 * 1000 + 1), false)

  // More than 5 minutes in the future
  assert.equal(verifyClickToken('job-123', token, now - 5 * 60 * 1000 - 1), false)
})
