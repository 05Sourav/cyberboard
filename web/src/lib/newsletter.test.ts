import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KIT_FORM_ACTION,
  HONEYPOT_FIELD_NAME,
  submitNewsletterForm,
} from './newsletter.ts'

function createMockForm(fields: Record<string, string>) {
  let submittedNatively = false
  const entries = new Map<string, string>(Object.entries(fields))

  // Minimal FormData-compatible global shim if needed
  const form = {
    _entries: entries,
    submit() {
      submittedNatively = true
    },
  }

  return {
    form: form as unknown as HTMLFormElement,
    wasSubmittedNatively: () => submittedNatively,
  }
}

// Polyfill FormData for mock form objects in Node test environment
class MockFormData {
  private map: Map<string, string>
  constructor(form: { _entries?: Map<string, string> }) {
    this.map = new Map(form._entries || [])
  }
  get(key: string) {
    return this.map.get(key) ?? null
  }
  delete(key: string) {
    this.map.delete(key)
  }
}

test('submitNewsletterForm: posts to Kit with no-cors when valid email is provided', async () => {
  const origFormData = globalThis.FormData
  globalThis.FormData = MockFormData as unknown as typeof FormData

  try {
    const { form, wasSubmittedNatively } = createMockForm({
      email_address: 'alice@example.com',
      [HONEYPOT_FIELD_NAME]: '',
    })

    let capturedUrl = ''
    let capturedInit: RequestInit | undefined
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedInit = init
      return new Response(null, { status: 200 })
    }

    const outcome = await submitNewsletterForm(form, mockFetch)
    assert.equal(outcome, 'submitted')
    assert.equal(capturedUrl, KIT_FORM_ACTION)
    assert.equal(capturedInit?.method, 'POST')
    assert.equal(capturedInit?.mode, 'no-cors')
    assert.equal(wasSubmittedNatively(), false)
  } finally {
    globalThis.FormData = origFormData
  }
})

test('submitNewsletterForm: silently ignores submission when honeypot field is filled', async () => {
  const origFormData = globalThis.FormData
  globalThis.FormData = MockFormData as unknown as typeof FormData

  try {
    const { form, wasSubmittedNatively } = createMockForm({
      email_address: 'bot@spam.example',
      [HONEYPOT_FIELD_NAME]: 'https://spam.example',
    })

    let fetchCalled = false
    const mockFetch: typeof fetch = async () => {
      fetchCalled = true
      return new Response(null, { status: 200 })
    }

    const outcome = await submitNewsletterForm(form, mockFetch)
    assert.equal(outcome, 'honeypot')
    assert.equal(fetchCalled, false)
    assert.equal(wasSubmittedNatively(), false)
  } finally {
    globalThis.FormData = origFormData
  }
})

test('submitNewsletterForm: falls back to native form.submit() if fetch throws', async () => {
  const origFormData = globalThis.FormData
  globalThis.FormData = MockFormData as unknown as typeof FormData

  try {
    const { form, wasSubmittedNatively } = createMockForm({
      email_address: 'alice@example.com',
      [HONEYPOT_FIELD_NAME]: '',
    })

    const failingFetch: typeof fetch = async () => {
      throw new Error('Network error')
    }

    const outcome = await submitNewsletterForm(form, failingFetch)
    assert.equal(outcome, 'fallback')
    assert.equal(wasSubmittedNatively(), true)
  } finally {
    globalThis.FormData = origFormData
  }
})
