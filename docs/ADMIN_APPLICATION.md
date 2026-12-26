# HUVVAN CONNECT — Admin Application Guide

**Route:** `/admin.html`  
**Component:** [src/pages/AdminDashboard.tsx](file:///Users/kiran/Desktop/OUR%20CONNECT/src/pages/AdminDashboard.tsx)

15-item sidebar navigation: Dashboard, Website & Branding, Events, Registration Forms, Students, Registrations, Payment Verification, Refunds, Tickets & Attendance, Hosts, Google Sheets, Notifications, Reports, Audit Logs, Settings.

All destructive and sensitive actions use validated `<ConfirmDialog>` modals requiring explicit reasons (zero `window.prompt()` calls).
