// A whole bcrypt hash: version, cost, then 53 characters of salt and digest. A typed
// password can start the same way, so the start alone proves nothing.
export const isBcryptHash = (value: string): boolean => /^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(value)
