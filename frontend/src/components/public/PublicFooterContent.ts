export type LegalPageKey = 'terms' | 'privacy' | 'refund' | 'faq' | 'support';

export const COMPANY_CONTACT_CONFIG = {
  companyName: 'HUVVAN Private Limited',
  brandName: 'HUVVAN CONNECT',
  tagline: 'Connect with the Future.',
  description: 'Empowering the next generation through technology, practical learning and innovation.',
  // Leave blank until verified official details are provided — blank fields are hidden publicly.
  email: '',
  phone: '',
  address: '',
  businessHours: '',
  socialLinks: {
    linkedin: '',
    instagram: '',
    youtube: '',
    facebook: '',
  },
} as const;

export const PARTNERSHIP_TYPES = [
  'College Collaboration',
  'Technical Workshops',
  'Hackathon Organization',
  'Corporate Partnership',
  'Sponsorship',
  'Other',
] as const;

export interface LegalPageSection {
  heading: string;
  body: string;
}

export interface LegalPageDoc {
  key: LegalPageKey;
  title: string;
  isDraft: boolean;
  intro: string;
  sections: LegalPageSection[];
}

export const LEGAL_AND_SUPPORT_DOCS: Record<LegalPageKey, LegalPageDoc> = {
  terms: {
    key: 'terms',
    title: 'Terms & Conditions',
    isDraft: true,
    intro:
      'Draft terms prepared for HUVVAN Private Limited. This document is pending formal legal review and company approval before taking final binding effect.',
    sections: [
      {
        heading: '1. Student Account Responsibilities',
        body: 'Students must provide accurate registration details, maintain the confidentiality of their login credentials, and notify the organizer if unauthorized account activity is suspected.',
      },
      {
        heading: '2. Event Registration and Eligibility',
        body: 'Event eligibility, prerequisites, and seat capacity are defined by the event organizer for each published event. Registrations are subject to seat availability and organizer review where applicable.',
      },
      {
        heading: '3. Free and Paid Event Participation',
        body: 'Free events do not require payment submission. Paid events display the applicable registration fee prior to registration submission.',
      },
      {
        heading: '4. Manual UPI Payment Verification',
        body: 'For paid events, participants submit their UPI payment reference (UTR) and payment proof for manual administrative verification before a paid entry ticket is issued.',
      },
      {
        heading: '5. Digital Ticket Usage',
        body: 'Each issued digital entry ticket and QR code is unique to the registered participant and event. Tickets are intended for single-use entry verification and must not be duplicated or transferred.',
      },
      {
        heading: '6. Event Attendance and Participant Conduct',
        body: 'Participants must present a valid digital ticket during the active check-in window and follow all venue guidelines and organizer codes of conduct.',
      },
      {
        heading: '7. Event Schedule Changes and Cancellations',
        body: 'Organizers may update event schedules, venues, or program timings when necessary. Registered participants are notified through in-app notifications, and existing valid QR codes reflect the latest schedule.',
      },
      {
        heading: '8. Intellectual Property',
        body: 'All platform branding, logos, interface elements, and original event materials remain the property of HUVVAN Private Limited or their respective rights holders.',
      },
      {
        heading: '9. Account Misuse and Suspension',
        body: 'Fraudulent payment submissions, ticket tampering, or disruptive behavior may result in registration rejection, ticket revocation, or account suspension.',
      },
      {
        heading: '10. Grievance Resolution',
        body: 'Formal grievance redressal contact details and escalation timelines will be published upon final legal approval by HUVVAN Private Limited.',
      },
    ],
  },
  privacy: {
    key: 'privacy',
    title: 'Privacy Policy',
    isDraft: true,
    intro:
      'Draft privacy notice reflecting current HUVVAN CONNECT platform practices. Pending formal review and approval by HUVVAN Private Limited.',
    sections: [
      {
        heading: '1. Student Account Information',
        body: 'We collect account details provided during signup, including display name, unique Student ID, optional institutional details, and securely hashed password credentials.',
      },
      {
        heading: '2. Registration Information',
        body: 'When registering for an event, we store your submitted form responses, registration status, and associated event identifiers to manage participation.',
      },
      {
        heading: '3. Payment Verification Information',
        body: 'For paid events, we store the payer name, UPI reference (UTR), payment date, reported amount, and uploaded payment proof strictly for manual administrative verification.',
      },
      {
        heading: '4. Data Collection and Usage',
        body: 'Information is used solely to operate event registration, ticket issuance, schedule notifications, attendance verification, and platform administration.',
      },
      {
        heading: '5. Data Security and Retention',
        body: 'Passwords are stored using salted PBKDF2-SHA256 hashing. Payment proofs are served through authenticated access controls restricted to authorized administrators and the owning student.',
      },
      {
        heading: '6. User Privacy Rights',
        body: 'Students may view and update their profile information directly in the Student Dashboard. Additional formal data-request procedures will be published following legal review.',
      },
      {
        heading: '7. Cookies and Session Management',
        body: 'Session tokens are used to maintain authenticated access and can be revoked on logout or administrative suspension.',
      },
      {
        heading: '8. Third-Party Service Providers',
        body: 'HUVVAN CONNECT uses secure cloud infrastructure for real-time platform operations and authorized organizer and administrator verification.',
      },
      {
        heading: '9. Privacy-Related Contact Information',
        body: 'Official privacy officer contact details will be added here once verified and approved by HUVVAN Private Limited.',
      },
    ],
  },
  refund: {
    key: 'refund',
    title: 'Refund & Cancellation Policy',
    isDraft: true,
    intro:
      'Draft refund and cancellation guidelines for HUVVAN CONNECT. Specific deadlines, processing timelines, and binding terms will be finalized by HUVVAN Private Limited upon legal review.',
    sections: [
      {
        heading: '1. Student Cancellation Requests',
        body: 'Students seeking to cancel a registration should contact the event organizer directly before the event begins. Eligibility depends on the specific event policy.',
      },
      {
        heading: '2. Organizer-Initiated Cancellations',
        body: 'If an organizer cancels an event, registered participants are notified via the platform and eligible verified payments are reviewed for refund processing.',
      },
      {
        heading: '3. Duplicate Payments',
        body: 'Verified duplicate payment references submitted for the same registration are flagged during manual review for reconciliation with the organizer.',
      },
      {
        heading: '4. Incorrect Payment Amounts',
        body: 'If a payment amount differs from the published event fee, verification may be paused and the participant notified to resolve the discrepancy with the organizer.',
      },
      {
        heading: '5. Refund Eligibility',
        body: 'Refund eligibility is assessed against verified payment records and the rules published for the specific event. No unverified payments are eligible for refund.',
      },
      {
        heading: '6. Refund Processing Procedure',
        body: 'Approved refunds are recorded by authorized administrators with external transaction references for transparent tracking and auditing.',
      },
      {
        heading: '7. Event Postponement and Rescheduling',
        body: 'When an event is rescheduled, existing approved registrations and valid digital QR tickets automatically remain valid for the updated schedule.',
      },
    ],
  },
  faq: {
    key: 'faq',
    title: 'Frequently Asked Questions',
    isDraft: false,
    intro: 'Common questions about registering, attending, and participating in HUVVAN CONNECT events.',
    sections: [
      {
        heading: 'How do I register for an event?',
        body: 'Create a Student account, open Explore Events inside your Student Dashboard, and click Register Now on any eligible event.',
      },
      {
        heading: 'How do paid events work?',
        body: 'After completing Step 1 of registration, scan the official event payment QR, submit your UTR reference and payment screenshot, and wait for manual administrative verification.',
      },
      {
        heading: 'How do free events work?',
        body: 'Free events skip the payment step and issue your digital QR entry ticket immediately upon completing registration.',
      },
      {
        heading: 'What happens if an event schedule changes?',
        body: 'Your existing Ticket ID and QR code remain valid automatically. You will receive an in-app notification with the updated timings and can download the latest PDF or PNG copy.',
      },
      {
        heading: 'Can I download and print my ticket?',
        body: 'Yes. Open My Tickets in the Student Dashboard to download your PDF or PNG ticket or print it directly.',
      },
    ],
  },
  support: {
    key: 'support',
    title: 'Help & Support',
    isDraft: false,
    intro: 'Need assistance with your account, event registration, payment verification, or digital entry ticket?',
    sections: [
      {
        heading: 'Check Event & Ticket Status',
        body: 'Log in to your Student Dashboard to view live registration statuses, payment verification progress, updated program schedules, and issued QR tickets.',
      },
      {
        heading: 'Payment Verification Assistance',
        body: 'Ensure your uploaded payment proof clearly shows the UTR reference, date, and paid amount matching the event fee.',
      },
      {
        heading: 'Contact the Organizer',
        body: 'Use the Get in Touch button in the footer to prepare an enquiry for HUVVAN Private Limited.',
      },
    ],
  },
};

