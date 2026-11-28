import nodemailer from 'nodemailer';

interface BookingEmailPayload {
  customerEmail: string;
  customerName: string;
  ownerEmail: string;
  ownerName: string;
  equipmentName: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user, pass },
  });
}

export async function sendBookingConfirmationEmails(payload: BookingEmailPayload): Promise<void> {
  const transporter = getTransporter();
  if (!transporter) {
    console.log('[Mailer] SMTP not configured; skipping email notification for:', payload.equipmentName);
    return;
  }

  const from = process.env.SMTP_FROM || '"EquipGrid Rentals" <noreply@equipgrid.com>';

  try {
    await Promise.all([
      transporter.sendMail({
        from,
        to: payload.customerEmail,
        subject: `Booking Confirmed: ${payload.equipmentName}`,
        html: `
          <h2>Your Rental Booking is Confirmed!</h2>
          <p>Hi ${payload.customerName},</p>
          <p>Your payment was successful and your booking for <strong>${payload.equipmentName}</strong> is confirmed.</p>
          <ul>
            <li><strong>Rental Period:</strong> ${payload.startDate} to ${payload.endDate}</li>
            <li><strong>Total Paid:</strong> $${payload.totalAmount.toFixed(2)}</li>
          </ul>
          <p>Thank you for renting with EquipGrid!</p>
        `,
      }),
      transporter.sendMail({
        from,
        to: payload.ownerEmail,
        subject: `New Paid Booking: ${payload.equipmentName}`,
        html: `
          <h2>New Equipment Rental Booking</h2>
          <p>Hi ${payload.ownerName},</p>
          <p><strong>${payload.customerName}</strong> (${payload.customerEmail}) has booked your <strong>${payload.equipmentName}</strong>.</p>
          <ul>
            <li><strong>Rental Period:</strong> ${payload.startDate} to ${payload.endDate}</li>
            <li><strong>Total Amount:</strong> $${payload.totalAmount.toFixed(2)}</li>
          </ul>
        `,
      }),
    ]);
  } catch (error) {
    console.error('[Mailer] Failed to send email notification:', error);
  }
}
