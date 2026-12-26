# HUVVAN CONNECT — Production Security Configuration

Configured in [vercel.json](file:///Users/kiran/Desktop/OUR%20CONNECT/vercel.json):
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`
- Strict `Content-Security-Policy` allowing `'self'`, Google Fonts, and Convex WSS/HTTPS endpoints while blocking framing (`frame-ancestors 'none'`).

