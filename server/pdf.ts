import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export interface PdfReportPayload {
  reportUid: string;
  verificationId: string;
  verificationUrl: string;
  overallStatus: string;
  summary: string;
  aiEngine: string;
  createdAt: string;
  generatedByName: string;
  generatedByRole: string;
  medicine: {
    name: string;
    manufacturer: string;
    category: string;
  };
  batch: {
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    status: string;
    quantityUnits: number;
  };
  tests: Array<{
    parameter_name: string;
    measured_value: number | null;
    measured_text: string;
    min_limit: number | null;
    max_limit: number | null;
    unit: string;
    status: string;
    test_date: string;
    notes: string;
  }>;
  aiNotes?: string[];
}

export async function generateReportPdfBuffer(payload: PdfReportPayload): Promise<Buffer> {
  const qrPng = await QRCode.toBuffer(payload.verificationUrl, {
    type: 'png',
    width: 240,
    margin: 1,
    color: { dark: '#142B3B', light: '#FFFFFF' },
  });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const navy = '#142B3B';
    const teal = '#087F82';
    const green = '#16845B';
    const red = '#C94F4F';
    const muted = '#526675';
    const border = '#DCE5E7';
    const softBg = '#F5F8F8';

    // Header band
    doc.rect(0, 0, doc.page.width, 98).fill(navy);
    doc.fillColor('#FFFFFF').fontSize(22).font('Helvetica-Bold').text('MediCheck', 48, 30);
    doc.fillColor('#A7CBD0').fontSize(9.5).font('Helvetica').text('Smarter Medicine Quality. Transparent Verification.', 48, 57);

    doc.fillColor('#FFFFFF').fontSize(10).font('Helvetica-Bold').text('QUALITY VERIFICATION REPORT', 320, 32, { align: 'right', width: 227 });
    doc.fillColor('#D1E3E6').fontSize(9).font('Helvetica').text(`Report ID: ${payload.reportUid}`, 320, 49, { align: 'right', width: 227 });
    doc.text(`Generated: ${new Date(payload.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}`, 320, 63, { align: 'right', width: 227 });

    // Overall status banner row
    let y = 118;
    const statusColor = payload.overallStatus === 'PASS' ? green : payload.overallStatus === 'FAIL' ? red : teal;
    doc.roundedRect(48, y, doc.page.width - 96, 54, 6).fillAndStroke(softBg, border);
    doc.fillColor(muted).fontSize(8.5).font('Helvetica-Bold').text('OVERALL SCREENING STATUS', 64, y + 12);
    doc.fillColor(statusColor).fontSize(18).font('Helvetica-Bold').text(payload.overallStatus, 64, y + 25);

    doc.fillColor(muted).fontSize(8.5).font('Helvetica-Bold').text('VERIFICATION ID', 220, y + 12);
    doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text(payload.verificationId, 220, y + 28);

    doc.fillColor(muted).fontSize(8.5).font('Helvetica-Bold').text('ANALYSIS ENGINE', 380, y + 12);
    doc.fillColor(navy).fontSize(9.5).font('Helvetica').text(payload.aiEngine, 380, y + 28, { width: 150 });

    y += 74;

    // Two-column metadata section
    doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Medicine & Batch Details', 48, y);
    y += 18;
    doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor(border).lineWidth(1).stroke();
    y += 12;

    const leftRows: Array<[string, string]> = [
      ['Medicine Name', payload.medicine.name],
      ['Manufacturer', payload.medicine.manufacturer],
      ['Category', payload.medicine.category],
      ['Responsible User', `${payload.generatedByName} (${payload.generatedByRole})`],
    ];
    const rightRows: Array<[string, string]> = [
      ['Batch Number', payload.batch.batchNumber],
      ['Manufacturing Date', payload.batch.manufacturingDate],
      ['Expiry Date', payload.batch.expiryDate],
      ['Batch Status', payload.batch.status],
    ];

    const startY = y;
    for (const [k, v] of leftRows) {
      doc.fillColor(muted).fontSize(8.5).font('Helvetica').text(k, 48, y);
      doc.fillColor(navy).fontSize(9.5).font('Helvetica-Bold').text(v, 145, y, { width: 145 });
      y += 18;
    }
    let ry = startY;
    for (const [k, v] of rightRows) {
      doc.fillColor(muted).fontSize(8.5).font('Helvetica').text(k, 310, ry);
      doc.fillColor(navy).fontSize(9.5).font('Helvetica-Bold').text(v, 415, ry, { width: 132 });
      ry += 18;
    }

    y = Math.max(y, ry) + 14;

    // Test parameter table
    doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Recorded Parameter Results', 48, y);
    y += 18;

    const cols = [
      { label: 'Parameter', x: 48, w: 120 },
      { label: 'Measured', x: 168, w: 80 },
      { label: 'Reference Limit', x: 248, w: 110 },
      { label: 'Test Date', x: 358, w: 72 },
      { label: 'Status', x: 430, w: 52 },
      { label: 'Notes', x: 482, w: 66 },
    ];

    doc.rect(48, y, doc.page.width - 96, 22).fill(navy);
    for (const col of cols) {
      doc.fillColor('#FFFFFF').fontSize(8).font('Helvetica-Bold').text(col.label, col.x + 4, y + 7, { width: col.w - 6 });
    }
    y += 22;

    if (payload.tests.length === 0) {
      doc.rect(48, y, doc.page.width - 96, 28).fillAndStroke('#FFFFFF', border);
      doc.fillColor(muted).fontSize(9).font('Helvetica').text('No screening parameter tests recorded yet for this batch.', 56, y + 9);
      y += 32;
    } else {
      payload.tests.forEach((t, idx) => {
        if (y > 660) {
          doc.addPage();
          y = 48;
        }
        const rowBg = idx % 2 === 0 ? '#FFFFFF' : softBg;
        const rowH = 26;
        doc.rect(48, y, doc.page.width - 96, rowH).fillAndStroke(rowBg, border);
        const measured = t.unit === 'Grade'
          ? (t.measured_text || (t.measured_value === 1 ? 'Conforms' : 'Non-conforming'))
          : (t.measured_value !== null ? `${t.measured_value.toFixed(2)} ${t.unit}` : 'N/A');
        const limits = t.unit === 'Grade'
          ? 'Grade 1'
          : (t.min_limit !== null && t.max_limit !== null ? `${t.min_limit.toFixed(2)}–${t.max_limit.toFixed(2)} ${t.unit}` : 'N/A');
        const shortNotes = (t.notes || '—').slice(0, 20);

        doc.fillColor(navy).fontSize(8.5).font('Helvetica-Bold').text(t.parameter_name, cols[0].x + 4, y + 8, { width: cols[0].w - 6 });
        doc.fillColor(navy).fontSize(8.5).font('Helvetica').text(measured, cols[1].x + 4, y + 8, { width: cols[1].w - 6 });
        doc.fillColor(muted).fontSize(8).font('Helvetica').text(limits, cols[2].x + 4, y + 8, { width: cols[2].w - 6 });
        doc.fillColor(muted).fontSize(8).font('Helvetica').text(t.test_date, cols[3].x + 4, y + 8, { width: cols[3].w - 6 });
        doc.fillColor(t.status === 'PASS' ? green : red).fontSize(8.5).font('Helvetica-Bold').text(t.status, cols[4].x + 4, y + 8, { width: cols[4].w - 6 });
        doc.fillColor(muted).fontSize(7.5).font('Helvetica').text(shortNotes, cols[5].x + 4, y + 8, { width: cols[5].w - 6 });
        y += rowH;
      });
    }

    y += 18;
    if (y > 590) {
      doc.addPage();
      y = 48;
    }

    // Executive summary & QR verification card
    doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Executive Summary & Verification', 48, y);
    y += 16;
    doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor(border).stroke();
    y += 12;

    doc.fillColor(navy).fontSize(9).font('Helvetica').text(payload.summary, 48, y, { width: 350, lineGap: 3 });
    let notesY = y + 52;
    if (payload.aiNotes && payload.aiNotes.length > 0) {
      doc.fillColor(teal).fontSize(8.5).font('Helvetica-Bold').text('Key Observations (Decision-Support):', 48, notesY);
      notesY += 14;
      for (const note of payload.aiNotes.slice(0, 3)) {
        doc.fillColor(muted).fontSize(8.2).font('Helvetica').text(`• ${note}`, 54, notesY, { width: 344 });
        notesY += 20;
      }
    }

    // QR code on right side
    doc.image(qrPng, 424, y - 4, { width: 108, height: 108 });
    doc.fillColor(muted).fontSize(7.5).font('Helvetica').text('Scan to verify public record', 416, y + 108, { width: 124, align: 'center' });
    doc.fillColor(teal).fontSize(7.5).font('Helvetica-Bold').text(payload.verificationId, 416, y + 120, { width: 124, align: 'center' });

    // Footer disclaimer
    const footerY = doc.page.height - 76;
    doc.moveTo(48, footerY).lineTo(doc.page.width - 48, footerY).strokeColor(border).stroke();
    doc.fillColor(muted).fontSize(7.5).font('Helvetica').text(
      'IMPORTANT NOTICE: MediCheck performs software-based comparison of user-entered screening measurements against configured reference limits and automated decision-support summaries. It does not perform physical laboratory testing, prescribe treatment, or provide regulatory certification.',
      48,
      footerY + 10,
      { width: doc.page.width - 96, lineGap: 2 }
    );

    doc.end();
  });
}
