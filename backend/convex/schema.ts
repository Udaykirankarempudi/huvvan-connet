import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  // ============ IDENTITY DOMAIN ============
  users: defineTable({
    email: v.string(),
    username: v.string(),
    studentId: v.optional(v.string()), // permanent public Student ID e.g. HC-STU-2026-1001
    loginNameKey: v.optional(v.string()), // normalized unique lowercase login name for indexed lookup
    profilePhotoStorageId: v.optional(v.id('_storage')),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    passwordAlgo: v.optional(v.string()), // e.g. 'pbkdf2-sha256:v1' | 'scrypt:v2'
    passwordVersion: v.optional(v.number()),
    role: v.union(
      v.literal('student'),
      v.literal('admin'),
      v.literal('host')
    ),
    status: v.union(v.literal('active'), v.literal('suspended'), v.literal('pending_verification')),
    fullName: v.string(),
    phone: v.optional(v.string()),
    institution: v.optional(v.string()),
    department: v.optional(v.string()),
    academicYear: v.optional(v.string()),
    emailVerified: v.boolean(),
    phoneVerified: v.boolean(),
    googleSub: v.optional(v.string()),
    clerkUserId: v.optional(v.string()),
    pictureUrl: v.optional(v.string()),
    authProvider: v.optional(v.union(v.literal('legacy'), v.literal('google'), v.literal('clerk'))),
    approvalStatus: v.optional(v.union(v.literal('approved'), v.literal('pending'), v.literal('rejected'))),
    rejectionReason: v.optional(v.string()),
    termsAcceptedAt: v.optional(v.number()),
    mfaEnabled: v.boolean(),
    mfaSecret: v.optional(v.string()),
    mfaRecoveryCodeHashes: v.optional(v.array(v.string())),
    passwordRecoveryCodeHashes: v.optional(v.array(v.string())),
    mfaEnrolledAt: v.optional(v.number()),
    mfaFailedAttempts: v.optional(v.number()),
    mfaLockedUntil: v.optional(v.number()),
    permissions: v.array(v.string()),
    failedLoginAttempts: v.number(),
    lockedUntil: v.optional(v.number()),
    lastLoginAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_email', ['email'])
    .index('by_username', ['username'])
    .index('by_phone', ['phone'])
    .index('by_role', ['role'])
    .index('by_status', ['status'])
    .index('by_google_sub', ['googleSub'])
    .index('by_clerk_user_id', ['clerkUserId'])
    .index('by_student_id', ['studentId'])
    .index('by_role_login_key', ['role', 'loginNameKey'])
    .index('by_role_status', ['role', 'status'])
    .index('by_role_created_at', ['role', 'createdAt'])
    .searchIndex('search_students', {
      searchField: 'fullName',
      filterFields: ['role', 'status', 'institution', 'department', 'academicYear'],
    }),

  authRateLimits: defineTable({
    key: v.string(),
    count: v.number(),
    windowStart: v.number(),
    blockedUntil: v.optional(v.number()),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  studentStatsBuckets: defineTable({
    kind: v.union(
      v.literal('global'),
      v.literal('institution'),
      v.literal('department'),
      v.literal('daily_signup')
    ),
    bucketKey: v.string(),
    displayLabel: v.string(),
    total: v.number(),
    active: v.number(),
    suspended: v.number(),
    pending: v.number(),
    updatedAt: v.number(),
  })
    .index('by_kind_key', ['kind', 'bucketKey'])
    .index('by_kind_active', ['kind', 'active']),

  hostInvitations: defineTable({
    email: v.string(),
    fullName: v.string(),
    tokenHash: v.string(),
    permissions: v.array(v.string()),
    invitedBy: v.id('users'),
    status: v.union(v.literal('pending'), v.literal('accepted'), v.literal('revoked'), v.literal('expired')),
    expiresAt: v.number(),
    acceptedByUserId: v.optional(v.id('users')),
    acceptedAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_email', ['email'])
    .index('by_status', ['status']),

  oauthStates: defineTable({
    stateHash: v.string(),
    codeVerifier: v.string(),
    role: v.union(v.literal('student'), v.literal('host'), v.literal('admin')),
    mode: v.union(v.literal('login'), v.literal('signup')),
    redirectUri: v.string(),
    expiresAt: v.number(),
    consumedAt: v.optional(v.number()),
    createdAt: v.number(),
  }).index('by_state_hash', ['stateHash']),

  sessions: defineTable({
    userId: v.id('users'),
    tokenHash: v.string(),
    mfaVerified: v.boolean(),
    expiresAt: v.number(),
    idleExpiresAt: v.optional(v.number()),
    lastActiveAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId']),

  otpChallenges: defineTable({
    userId: v.id('users'),
    channel: v.union(v.literal('email'), v.literal('sms'), v.literal('mfa')),
    destination: v.string(),
    codeHash: v.string(),
    attempts: v.number(),
    maxAttempts: v.number(),
    expiresAt: v.number(),
    lastSentAt: v.number(),
    consumedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_user_channel', ['userId', 'channel']),

  passwordResetTokens: defineTable({
    userId: v.id('users'),
    tokenHash: v.string(),
    expiresAt: v.number(),
    usedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_token_hash', ['tokenHash'])
    .index('by_user', ['userId']),

  // ============ WEBSITE & EVENTS DOMAIN ============
  websiteSettings: defineTable({
    key: v.string(), // 'draft' | 'published'
    companyName: v.string(),
    tagline: v.string(),
    websiteTitle: v.string(),
    primaryColor: v.string(),
    secondaryColor: v.string(),
    accentColor: v.string(),
    contactEmail: v.string(),
    contactPhone: v.string(),
    address: v.string(),
    socialLinks: v.object({
      github: v.optional(v.string()),
      linkedin: v.optional(v.string()),
      x: v.optional(v.string()),
      instagram: v.optional(v.string()),
    }),
    termsText: v.string(),
    privacyText: v.string(),
    footerText: v.string(),
    updatedBy: v.optional(v.id('users')),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  websiteSections: defineTable({
    sectionKey: v.string(),
    title: v.string(),
    subtitle: v.string(),
    body: v.string(),
    ctaLabel: v.optional(v.string()),
    ctaHref: v.optional(v.string()),
    order: v.number(),
    visible: v.boolean(),
    published: v.boolean(),
    updatedAt: v.number(),
  })
    .index('by_section_key', ['sectionKey'])
    .index('by_published', ['published']),

  media: defineTable({
    storageId: v.id('_storage'),
    fileName: v.string(),
    mimeType: v.string(),
    purpose: v.string(),
    uploadedBy: v.id('users'),
    isPrivate: v.boolean(),
    createdAt: v.number(),
  }).index('by_purpose', ['purpose']),

  events: defineTable({
    eventCode: v.string(), // HC-EVT-*
    title: v.string(),
    category: v.union(
      v.literal('Hackathon'),
      v.literal('Workshop'),
      v.literal('Competition'),
      v.literal('Summit'),
      v.literal('Innovation')
    ),
    bannerUrl: v.optional(v.string()),
    bannerStorageId: v.optional(v.id('_storage')),
    description: v.string(),
    startDate: v.optional(v.string()), // canonical YYYY-MM-DD (IST)
    endDate: v.optional(v.string()), // canonical YYYY-MM-DD (IST)
    registrationOpenDate: v.optional(v.string()), // canonical YYYY-MM-DD (IST)
    registrationCloseDate: v.optional(v.string()), // canonical YYYY-MM-DD (IST)
    startAt: v.number(),
    endAt: v.number(),
    mode: v.union(v.literal('in_person'), v.literal('online'), v.literal('hybrid')),
    venue: v.string(),
    registrationOpenAt: v.number(),
    registrationCloseAt: v.number(),
    programStartAt: v.optional(v.number()), // earliest active session start ms
    checkInMode: v.optional(v.union(v.literal('automatic'), v.literal('legacy_manual'))),
    checkInOpenAt: v.optional(v.number()),
    checkInCloseAt: v.optional(v.number()),
    legacyCheckInOpenAt: v.optional(v.number()),
    legacyCheckInCloseAt: v.optional(v.number()),
    scheduleVersion: v.optional(v.number()),
    scheduleUpdatedBy: v.optional(v.id('users')),
    scheduleUpdatedAt: v.optional(v.number()),
    feeInr: v.number(),
    capacity: v.number(),
    registeredCount: v.number(),
    eligibility: v.string(),
    rules: v.string(),
    prizes: v.optional(v.string()),
    certificateAvailable: v.boolean(),
    status: v.union(
      v.literal('draft'),
      v.literal('published'),
      v.literal('registration_closed'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('archived')
    ),
    deletedAt: v.optional(v.number()),
    deletedBy: v.optional(v.id('users')),
    deletionReason: v.optional(v.string()),
    previousStatus: v.optional(v.string()),
    createdBy: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_event_code', ['eventCode'])
    .index('by_status', ['status'])
    .index('by_category', ['category']),

  eventPrograms: defineTable({
    eventId: v.id('events'),
    title: v.string(),
    programDate: v.string(), // canonical YYYY-MM-DD (IST)
    startTime: v.string(), // HH:MM (24-hour IST)
    endTime: v.optional(v.string()), // HH:MM (24-hour IST)
    description: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.optional(v.number()),
    status: v.union(v.literal('active'), v.literal('cancelled')),
    deletedAt: v.optional(v.number()),
    scheduleVersion: v.optional(v.number()),
    updatedBy: v.optional(v.id('users')),
    createdBy: v.id('users'),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index('by_event', ['eventId']),

  eventScheduleHistory: defineTable({
    eventId: v.id('events'),
    programId: v.optional(v.id('eventPrograms')),
    scheduleVersion: v.number(),
    action: v.union(v.literal('added'), v.literal('updated'), v.literal('removed')),
    sessionTitle: v.string(),
    previousDate: v.optional(v.string()),
    previousStartTime: v.optional(v.string()),
    previousEndTime: v.optional(v.string()),
    newDate: v.optional(v.string()),
    newStartTime: v.optional(v.string()),
    newEndTime: v.optional(v.string()),
    previousCheckInOpenAt: v.optional(v.number()),
    newCheckInOpenAt: v.optional(v.number()),
    updatedBy: v.id('users'),
    updatedAt: v.number(),
  }).index('by_event', ['eventId']),

  eventReminders: defineTable({
    eventId: v.id('events'),
    scheduleVersion: v.number(),
    intervalMinutes: v.number(), // 1440 (24h), 60 (1h), 15 (15m)
    triggerAt: v.number(),
    scheduledFunctionId: v.optional(v.id('_scheduled_functions')),
    status: v.union(
      v.literal('scheduled'),
      v.literal('delivered'),
      v.literal('cancelled'),
      v.literal('invalidated')
    ),
    deliveredAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index('by_event', ['eventId'])
    .index('by_event_status', ['eventId', 'status']),

  registrationForms: defineTable({
    eventId: v.id('events'),
    version: v.number(),
    fields: v.array(
      v.object({
        id: v.string(),
        label: v.string(),
        type: v.union(v.literal('text'), v.literal('dropdown'), v.literal('checkbox'), v.literal('radio')),
        required: v.boolean(),
        options: v.optional(v.array(v.string())),
        placeholder: v.optional(v.string()),
      })
    ),
    updatedBy: v.id('users'),
    updatedAt: v.number(),
  }).index('by_event', ['eventId']),

  registrationFormHistory: defineTable({
    eventId: v.id('events'),
    version: v.number(),
    fieldsJson: v.string(),
    savedBy: v.id('users'),
    savedAt: v.number(),
  }).index('by_event', ['eventId']),

  hostAssignments: defineTable({
    eventId: v.id('events'),
    hostUserId: v.id('users'),
    assignedBy: v.id('users'),
    active: v.boolean(),
    createdAt: v.number(),
  })
    .index('by_event', ['eventId'])
    .index('by_host', ['hostUserId'])
    .index('by_event_host', ['eventId', 'hostUserId']),

  // ============ REGISTRATION & FINANCE DOMAIN ============
  registrations: defineTable({
    registrationCode: v.string(), // HC-REG-*
    eventId: v.id('events'),
    userId: v.id('users'),
    formVersion: v.number(),
    answersJson: v.string(),
    feeSnapshotInr: v.number(),
    status: v.union(
      v.literal('pending'),
      v.literal('approved'),
      v.literal('rejected'),
      v.literal('cancelled')
    ),
    paymentStatus: v.union(
      v.literal('not_required'),
      v.literal('awaiting_submission'),
      v.literal('under_review'),
      v.literal('resubmission_requested'),
      v.literal('verified'),
      v.literal('rejected'),
      v.literal('refunded')
    ),
    adminRemarks: v.optional(v.string()),
    reviewedBy: v.optional(v.id('users')),
    reviewedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_code', ['registrationCode'])
    .index('by_event', ['eventId'])
    .index('by_user', ['userId'])
    .index('by_event_user', ['eventId', 'userId'])
    .index('by_status', ['status']),

  paymentConfig: defineTable({
    scope: v.string(), // 'default' or eventId string
    eventId: v.optional(v.id('events')),
    enabled: v.boolean(),
    upiId: v.string(),
    payeeName: v.string(),
    instructions: v.string(),
    qrStorageId: v.optional(v.id('_storage')),
    updatedBy: v.id('users'),
    updatedAt: v.number(),
  }).index('by_scope', ['scope']),

  paymentConfigHistory: defineTable({
    scope: v.string(),
    snapshotJson: v.string(),
    updatedBy: v.id('users'),
    updatedAt: v.number(),
  }).index('by_scope', ['scope']),

  payments: defineTable({
    registrationId: v.id('registrations'),
    eventId: v.id('events'),
    userId: v.id('users'),
    payerName: v.string(),
    utrReference: v.string(),
    paymentDate: v.string(),
    reportedAmountInr: v.number(),
    verifiedAmountInr: v.optional(v.number()),
    proofStorageId: v.optional(v.id('_storage')),
    studentRemarks: v.optional(v.string()),
    status: v.union(
      v.literal('under_review'),
      v.literal('verified'),
      v.literal('rejected'),
      v.literal('resubmission_requested')
    ),
    verificationRemarks: v.optional(v.string()),
    verifiedBy: v.optional(v.id('users')),
    verifiedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_registration', ['registrationId'])
    .index('by_utr', ['utrReference'])
    .index('by_user', ['userId'])
    .index('by_status', ['status'])
    .index('by_event', ['eventId']),

  refunds: defineTable({
    paymentId: v.id('payments'),
    registrationId: v.id('registrations'),
    eventId: v.id('events'),
    amountInr: v.number(),
    refundDate: v.string(),
    externalReference: v.string(),
    reason: v.string(),
    recordedBy: v.id('users'),
    createdAt: v.number(),
  })
    .index('by_payment', ['paymentId'])
    .index('by_external_ref', ['externalReference'])
    .index('by_registration', ['registrationId']),

  // ============ TICKETS & ATTENDANCE DOMAIN ============
  ticketSettings: defineTable({
    key: v.string(), // 'global'
    brandHeader: v.string(),
    entryInstructions: v.string(),
    supportEmail: v.string(),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  tickets: defineTable({
    ticketCode: v.string(), // HC-TKT-*
    registrationId: v.id('registrations'),
    eventId: v.id('events'),
    userId: v.id('users'),
    tokenHash: v.string(),
    tokenNonce: v.string(),
    tokenVersion: v.number(),
    qrPayloadPreview: v.optional(v.string()), // Only opaque token returned to owning student
    status: v.union(v.literal('issued'), v.literal('revoked')),
    revokedReason: v.optional(v.string()),
    issuedAt: v.number(),
    updatedAt: v.number(),
  })
    .index('by_ticket_code', ['ticketCode'])
    .index('by_registration', ['registrationId'])
    .index('by_token_hash', ['tokenHash'])
    .index('by_event', ['eventId'])
    .index('by_user', ['userId']),

  attendance: defineTable({
    ticketId: v.id('tickets'),
    registrationId: v.id('registrations'),
    eventId: v.id('events'),
    userId: v.id('users'),
    checkedInBy: v.id('users'),
    checkedInAt: v.number(),
    method: v.union(v.literal('qr_scan'), v.literal('manual_lookup'), v.literal('admin_correction')),
    correctionReason: v.optional(v.string()),
    correctedBy: v.optional(v.id('users')),
    correctedAt: v.optional(v.number()),
  })
    .index('by_ticket', ['ticketId'])
    .index('by_event', ['eventId'])
    .index('by_user', ['userId']),

  // ============ OPERATIONS DOMAIN ============
  notifications: defineTable({
    userId: v.id('users'),
    title: v.string(),
    message: v.string(),
    category: v.string(),
    read: v.boolean(),
    dedupeKey: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index('by_user', ['userId'])
    .index('by_user_dedupe', ['userId', 'dedupeKey']),

  announcements: defineTable({
    title: v.string(),
    message: v.string(),
    targetAudience: v.union(
      v.literal('active_students'),
      v.literal('event_participants'),
      v.literal('approved_students'),
      v.literal('pending_payments'),
      v.literal('verified_payments'),
      v.literal('assigned_hosts')
    ),
    eventId: v.optional(v.id('events')),
    recipientCount: v.number(),
    sentBy: v.id('users'),
    createdAt: v.number(),
  }),

  auditLogs: defineTable({
    actorId: v.optional(v.id('users')),
    actorEmail: v.string(),
    actorRole: v.string(),
    action: v.string(),
    entityType: v.string(),
    entityId: v.optional(v.string()),
    details: v.string(),
    createdAt: v.number(),
  }).index('by_created_at', ['createdAt']),

  sheetsConfig: defineTable({
    key: v.string(), // 'primary'
    spreadsheetId: v.string(),
    enabled: v.boolean(),
    autoSync: v.boolean(),
    lastSyncAt: v.optional(v.number()),
    lastSyncStatus: v.optional(v.string()),
    updatedBy: v.id('users'),
    updatedAt: v.number(),
  }).index('by_key', ['key']),

  syncJobs: defineTable({
    tabName: v.string(),
    status: v.union(v.literal('queued'), v.literal('success'), v.literal('failed')),
    rowCount: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    triggeredBy: v.id('users'),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  }).index('by_status', ['status']),

  sequences: defineTable({
    name: v.string(), // 'registration' | 'ticket' | 'event'
    value: v.number(),
  }).index('by_name', ['name']),
});

