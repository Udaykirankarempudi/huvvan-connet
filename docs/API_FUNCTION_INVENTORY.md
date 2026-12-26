# HUVVAN CONNECT — API Function Inventory

- `auth`: `signupStudent`, `verifyOtp`, `resendOtp`, `login`, `logout`, `me`, `updateMyProfile`, `requestPasswordReset`, `confirmPasswordReset`, `beginMfaEnrollment`, `confirmMfaEnrollment`, `verifyMfaChallenge`, `verifyRecoveryCode`, `revokeAllMySessions`, `revokeUserSessions`
- `cms`: `getPublishedWebsite`, `getCmsEditorData`, `saveSettingsDraft`, `publishSettings`, `upsertSection`
- `events`: `listPublishedEvents`, `getEventWithForm`, `listAllEventsAdmin`, `createEvent`, `updateEvent`, `updateEventStatus`, `duplicateEventDraft`, `saveRegistrationForm`, `getRegistrationFormAdmin`, `assignHostToEvent`
- `registrations`: `submitRegistration`, `listMyRegistrations`, `listAllRegistrationsAdmin`, `reviewRegistration`, `bulkApproveRegistrations`
- `payments`: `getPaymentConfigForEvent`, `savePaymentConfig`, `generateProofUploadUrl`, `submitPaymentProof`, `listMyPayments`, `listPaymentsAdmin`, `verifyPayment`, `recordRefund`, `listRefundsAdmin`
- `tickets`: `listMyTickets`, `listTicketsAdmin`, `revokeTicket`, `reissueTicket`, `issueMissingTicket`, `getTicketSettings`, `saveTicketSettings`
- `attendance`: `listHostAssignedEvents`, `listHostParticipants`, `scanAndCheckIn`, `adminCorrectAttendance`
- `operations`: `getAdminDashboardMetrics`, `listMyNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `listMyAttendanceHistory`, `sendAnnouncement`, `listUsersByRole`, `createStaffAccount`, `toggleUserSuspension`, `listAuditLogs`, `getSheetsIntegration`, `saveSheetsConfig`, `queueSheetsSync`
- `integrity`: `runReadOnlyIntegrityAudit` (`super_admin` only)
- `seed`: `seedDevData` (`internalMutation`, gated by `APP_ENV === 'development' || 'test'` & `ALLOW_DEV_SEED === 'true'`)
