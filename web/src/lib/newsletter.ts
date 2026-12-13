export const KIT_FORM_ACTION = 'https://app.kit.com/forms/10326967/subscriptions'
export const HONEYPOT_FIELD_NAME = 'company_website'

export type SubmitOutcome = 'honeypot' | 'submitted' | 'fallback'

export async function submitNewsletterForm(
  form: HTMLFormElement,
  fetchFn: typeof fetch = fetch
): Promise<SubmitOutcome> {
  const formData = new FormData(form)
  const honeypotValue = String(formData.get(HONEYPOT_FIELD_NAME) || '').trim()

  // Silently ignore bot submissions that fill the hidden honeypot field
  if (honeypotValue.length > 0) {
    return 'honeypot'
  }

  formData.delete(HONEYPOT_FIELD_NAME)

  try {
    await fetchFn(KIT_FORM_ACTION, {
      method: 'POST',
      mode: 'no-cors',
      body: formData,
    })
    return 'submitted'
  } catch {
    // Fall back to standard HTML form submission if fetch fails
    form.submit()
    return 'fallback'
  }
}
