// Prints fresh admin login secrets. Run it yourself and paste the values into
// Vercel (admin project -> Settings -> Environment Variables) and your password
// manager. Never commit them or send them in a chat.
import crypto from 'node:crypto';

const base32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const totp = Array.from(crypto.randomBytes(32), (b) => base32[b % 32]).join('');

console.log(`
ADMIN_PASSWORD=${crypto.randomBytes(18).toString('base64url')}
ADMIN_SESSION_SECRET=${crypto.randomBytes(48).toString('base64url')}
ADMIN_TOTP_SECRET=${totp}

Two-factor login: open Google Authenticator -> + -> "Enter a setup key",
use the ADMIN_TOTP_SECRET value as the key, type "Time based".
`);
