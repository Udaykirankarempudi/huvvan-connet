# HUVVAN CONNECT — Notification Architecture

- **In-App Notifications:** Live Convex `notifications` table with recipient ownership checks (`listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`) and targeted announcements (`sendAnnouncement` across 6 audience groups).
- **Email & SMS Channels:** Provider-independent interface in [convex/lib/otpProvider.ts](file:///Users/kiran/Desktop/OUR%20CONNECT/convex/lib/otpProvider.ts); no paid providers activated without approval.
