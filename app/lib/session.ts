// How long a sign-in lasts, for password and Google sign-in alike. Payload's default is two
// hours; Alex chose a week (2026-11-30). Signing out or removing the user still ends access
// at once, but a shared or lost computer stays signed in for up to this long.
export const SESSION_SECONDS = 60 * 60 * 24 * 7
