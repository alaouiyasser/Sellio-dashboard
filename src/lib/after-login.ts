// Where a merchant lands after logging in. Normally « Commandes »; when he came from the phone app « Sellio Confirm »
// (/confirm/login → « Je suis le marchand »), back to /confirm. Only these two places: nothing else is read.
const KEY = 'sellio-after-login'

export function rememberConfirmApp(): void { try { localStorage.setItem(KEY, '/confirm') } catch { /* private mode */ } }

/** The page to open after a merchant's login (and forget it). */
export function afterLoginPath(): '/confirm' | '/orders' {
  try {
    const v = localStorage.getItem(KEY)
    localStorage.removeItem(KEY)
    return v === '/confirm' ? '/confirm' : '/orders'
  } catch { return '/orders' }
}
