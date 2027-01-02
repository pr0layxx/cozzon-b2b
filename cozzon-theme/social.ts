export const socialPlatforms = [
  { name: 'Instagram', domains: ['instagram.com'], example: 'https://www.instagram.com/yourbrand/' },
  { name: 'IndiaMART', domains: ['indiamart.com'], example: 'https://www.indiamart.com/your-business/' },
  { name: 'WhatsApp', domains: ['wa.me', 'whatsapp.com'], example: 'https://wa.me/919876543210' },
  { name: 'Facebook', domains: ['facebook.com', 'fb.com'], example: 'https://www.facebook.com/yourbrand' },
  { name: 'LinkedIn', domains: ['linkedin.com'], example: 'https://www.linkedin.com/company/yourbrand/' },
  { name: 'YouTube', domains: ['youtube.com', 'youtu.be'], example: 'https://www.youtube.com/@yourbrand' },
  { name: 'Pinterest', domains: ['pinterest.com', 'pin.it'], example: 'https://www.pinterest.com/yourbrand/' },
]

export function profileUrl(value: unknown) {
  if (typeof value !== 'string') return
  try {
    const url = new URL(value.trim())
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url
  } catch {
    return
  }
}

export function platformFor(host: string) {
  return socialPlatforms.find(({ domains }) =>
    domains.some(domain => host === domain || host.endsWith('.' + domain))
  )
}

export function publicProfile(name: string, input: string) {
  let value = input.trim()
  if (name === 'Instagram' && /^@?[a-z0-9_](?:[a-z0-9_.]{0,28}[a-z0-9_])?$/i.test(value)
      && !value.includes('..') && !value.endsWith('.com')) {
    value = 'https://www.instagram.com/' + value.replace(/^@/, '') + '/'
  }
  if (name === 'WhatsApp' && /^\+?[\d ()-]+$/.test(value)) {
    const digits = value.replace(/\D/g, '')
    if (!/^[1-9]\d{6,14}$/.test(digits)) return
    value = 'https://wa.me/' + digits
  }
  if (!value.includes('://')) value = 'https://' + value
  const url = profileUrl(value)
  if (!url || platformFor(url.hostname)?.name !== name) return
  if (url.pathname === '/' && !(name === 'WhatsApp' && url.searchParams.get('phone'))) return
  return url.href
}
