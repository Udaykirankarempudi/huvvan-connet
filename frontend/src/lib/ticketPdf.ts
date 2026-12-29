import {
  formatCurrencyINR,
  formatDateOnlyDDMMYYYY,
  formatTime12hIst,
  formatTimestampIst,
  timestampToIstDateOnly,
} from './format';

export interface TicketPdfPayload {
  organizationName?: string;
  ticketCode: string;
  registrationCode: string;
  eventTitle: string;
  primarySessionTitle?: string;
  programDate?: string;
  programStartTime?: string;
  programEndTime?: string;
  programStartAt?: number;
  checkInOpenAt?: number;
  checkInCloseAt?: number;
  eventBannerUrl?: string | null;
  eventStartDate?: string;
  eventEndDate?: string;
  eventStartAt?: number;
  eventVenue: string;
  entryFeeInr?: number;
  paymentStatus: string;
  studentName: string;
  studentId?: string;
  institution?: string;
  department?: string;
  academicYear?: string;
  qrDataUrl: string;
}

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadTicketPdf(ticket: TicketPdfPayload): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });
  const w = doc.internal.pageSize.getWidth(); // 210
  const h = doc.internal.pageSize.getHeight(); // 148

  // Background
  doc.setFillColor(247, 247, 255);
  doc.rect(0, 0, w, h, 'F');

  // Outer card
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(8, 8, w - 16, h - 16, 4, 4, 'F');

  // Header band
  doc.setFillColor(23, 20, 92);
  doc.rect(8, 8, w - 16, 24, 'F');

  if (ticket.eventBannerUrl) {
    const bannerData = await fetchImageAsDataUrl(ticket.eventBannerUrl);
    if (bannerData) {
      try {
        doc.addImage(bannerData, 'JPEG', w - 58, 10, 46, 20, undefined, 'FAST');
      } catch {
        // Ignore unsupported banner format silently
      }
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(ticket.organizationName ?? 'HUVVAN CONNECT', 15, 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(199, 210, 254);
  doc.text('Official Digital Entry Ticket • One-Time Verification Pass', 15, 26);

  // Event title
  doc.setTextColor(23, 25, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const titleLines = doc.splitTextToSize(ticket.eventTitle, 118);
  doc.text(titleLines.slice(0, 2), 15, 41);

  const startDate =
    ticket.programDate ||
    ticket.eventStartDate ||
    (ticket.eventStartAt ? timestampToIstDateOnly(ticket.eventStartAt) : '');
  const endDate = ticket.eventEndDate || startDate;
  const dateDisplay = startDate
    ? endDate && endDate !== startDate && !ticket.programDate
      ? `${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}`
      : formatDateOnlyDDMMYYYY(startDate)
    : '—';

  const timeDisplay = ticket.programStartTime
    ? `${formatTime12hIst(ticket.programStartTime)}${ticket.programEndTime ? ` – ${formatTime12hIst(ticket.programEndTime)}` : ''}`
    : 'Pending Schedule';
  const checkInOpenDisplay = ticket.checkInOpenAt
    ? formatTimestampIst(ticket.checkInOpenAt)
    : 'Pending Program Schedule';
  const checkInCloseDisplay = ticket.checkInCloseAt
    ? formatTimestampIst(ticket.checkInCloseAt)
    : '';

  const feeDisplay = !ticket.entryFeeInr ? 'Free' : formatCurrencyINR(ticket.entryFeeInr);
  const paymentDisplay = ticket.paymentStatus.replace(/_/g, ' ').toUpperCase();

  const rows: [string, string][] = [
    ['Ticket ID', ticket.ticketCode],
    ['Registration ID', ticket.registrationCode || '—'],
    ['Student Name', ticket.studentName],
    ['Student ID', ticket.studentId ? `@${ticket.studentId}` : '—'],
    ...(ticket.primarySessionTitle ? [['Session', ticket.primarySessionTitle] as [string, string]] : []),
    ['Program Date', dateDisplay],
    ['Program Time', timeDisplay],
    ['Check-In Opens', checkInOpenDisplay],
    ...(checkInCloseDisplay ? [['Check-In Closes', checkInCloseDisplay] as [string, string]] : []),
    ['Venue', ticket.eventVenue || '—'],
    ['Fee / Payment', `${feeDisplay} • ${paymentDisplay}`],
  ];

  let y = 52;
  doc.setFontSize(8.2);
  for (const [label, value] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(116, 120, 149);
    doc.text(`${label}:`, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(23, 25, 54);
    const valLines = doc.splitTextToSize(String(value), 84);
    doc.text(valLines[0] ?? '', 47, y);
    y += 6.1;
  }

  // Entry verification QR box (right side)
  doc.setFillColor(247, 247, 255);
  doc.roundedRect(140, 40, 56, 74, 3, 3, 'F');
  doc.addImage(ticket.qrDataUrl, 'PNG', 146, 46, 44, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 20, 92);
  doc.text('ENTRY VERIFICATION QR', 168, 97, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(116, 120, 149);
  doc.text(ticket.ticketCode, 168, 103, { align: 'center' });
  doc.text('Scan at Host Check-in Desk', 168, 108, { align: 'center' });

  // Footer
  doc.setDrawColor(232, 232, 245);
  doc.line(15, 125, w - 15, 125);
  doc.setFontSize(7.2);
  doc.setTextColor(116, 120, 149);
  doc.text(
    'This entry QR code is unique to this registration and remains valid if program timings change. Please download the latest version before attending.',
    15,
    131
  );

  doc.save(`${ticket.ticketCode}.pdf`);
}

