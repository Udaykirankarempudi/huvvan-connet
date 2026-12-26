import { jsPDF } from 'jspdf';
import { formatCurrencyINR, formatDateOnlyDDMMYYYY, timestampToIstDateOnly } from './format';

export interface TicketPdfPayload {
  organizationName?: string;
  ticketCode: string;
  registrationCode: string;
  eventTitle: string;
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
  doc.rect(8, 8, w - 16, 26, 'F');

  // Optional banner strip on right of header if loadable
  if (ticket.eventBannerUrl) {
    const bannerData = await fetchImageAsDataUrl(ticket.eventBannerUrl);
    if (bannerData) {
      try {
        doc.addImage(bannerData, 'JPEG', w - 58, 10, 46, 22, undefined, 'FAST');
      } catch {
        // Ignore unsupported banner format silently
      }
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(ticket.organizationName ?? 'HUVVAN CONNECT', 15, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(199, 210, 254);
  doc.text('Official Digital Entry Ticket • One-Time Verification Pass', 15, 27);

  // Event title
  doc.setTextColor(23, 25, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const titleLines = doc.splitTextToSize(ticket.eventTitle, 118);
  doc.text(titleLines.slice(0, 2), 15, 45);

  const startDate =
    ticket.eventStartDate || (ticket.eventStartAt ? timestampToIstDateOnly(ticket.eventStartAt) : '');
  const endDate =
    ticket.eventEndDate || startDate;
  const dateDisplay = startDate
    ? endDate && endDate !== startDate
      ? `${formatDateOnlyDDMMYYYY(startDate)} – ${formatDateOnlyDDMMYYYY(endDate)}`
      : formatDateOnlyDDMMYYYY(startDate)
    : '—';

  const feeDisplay = !ticket.entryFeeInr ? 'Free' : formatCurrencyINR(ticket.entryFeeInr);
  const paymentDisplay = ticket.paymentStatus.replace(/_/g, ' ').toUpperCase();

  const rows: [string, string][] = [
    ['Ticket ID', ticket.ticketCode],
    ['Registration ID', ticket.registrationCode || '—'],
    ['Student Name', ticket.studentName],
    ['Student ID', ticket.studentId ? `@${ticket.studentId}` : '—'],
    ['Institution', ticket.institution || '—'],
    ['Event Date', dateDisplay],
    ['Venue', ticket.eventVenue || '—'],
    ['Entry Fee', feeDisplay],
    ['Payment Status', paymentDisplay],
  ];

  let y = 60;
  doc.setFontSize(9);
  for (const [label, value] of rows) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(116, 120, 149);
    doc.text(`${label}:`, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(23, 25, 54);
    const valLines = doc.splitTextToSize(String(value), 84);
    doc.text(valLines[0] ?? '', 48, y);
    y += 7.2;
  }

  // Entry verification QR box (right side)
  doc.setFillColor(247, 247, 255);
  doc.roundedRect(140, 42, 56, 72, 3, 3, 'F');
  doc.addImage(ticket.qrDataUrl, 'PNG', 146, 48, 44, 44);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(23, 20, 92);
  doc.text('ENTRY VERIFICATION QR', 168, 99, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(116, 120, 149);
  doc.text(ticket.ticketCode, 168, 105, { align: 'center' });
  doc.text('Scan at Host Check-in Desk', 168, 110, { align: 'center' });

  // Footer
  doc.setDrawColor(232, 232, 245);
  doc.line(15, 126, w - 15, 126);
  doc.setFontSize(7.5);
  doc.setTextColor(116, 120, 149);
  doc.text(
    'This entry QR code is unique to this registration and distinct from the event payment QR code. Valid for single check-in only.',
    15,
    132
  );

  doc.save(`${ticket.ticketCode}.pdf`);
}

