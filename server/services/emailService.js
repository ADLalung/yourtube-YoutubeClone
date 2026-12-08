import nodemailer from "nodemailer";

let cachedTransporter = null;
let transporterMode = "unknown";

const parseFromAddress = (rawFrom = "") => {
  const match = String(rawFrom).match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return {
      name: match[1].trim() || "YourTube",
      email: match[2].trim(),
    };
  }
  const trimmed = String(rawFrom).trim();
  return {
    name: "YourTube",
    email: trimmed || process.env.EMAIL_FROM || "no-reply@yourtube.com",
  };
};

export const isRealEmailConfigured = () =>
  Boolean(
    process.env.BREVO_API_KEY ||
      process.env.RESEND_API_KEY ||
      (process.env.EMAIL_USER && process.env.EMAIL_PASS)
  );

export const createTransporter = async () => {
  if (cachedTransporter) return cachedTransporter;

  // 1. Brevo HTTP API (HTTPS port 443 - works on Render free tier where SMTP ports are blocked)
  if (process.env.BREVO_API_KEY) {
    transporterMode = "brevo";
    cachedTransporter = {
      sendMail: async (options) => {
        const sender = parseFromAddress(options.from);
        const senderEmail = process.env.EMAIL_FROM || sender.email;
        const resp = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
            "api-key": process.env.BREVO_API_KEY,
          },
          body: JSON.stringify({
            sender: { name: sender.name, email: senderEmail },
            to: [{ email: options.to }],
            subject: options.subject,
            ...(options.html ? { htmlContent: options.html } : {}),
            ...(options.text ? { textContent: options.text } : {}),
          }),
          signal: AbortSignal.timeout(8000),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(
            data?.message || `Brevo API error (${resp.status})`
          );
        }
        return { messageId: data.messageId || `brevo_${Date.now()}` };
      },
    };
    return cachedTransporter;
  }

  // 2. Resend HTTP API (HTTPS port 443)
  if (process.env.RESEND_API_KEY) {
    transporterMode = "resend";
    cachedTransporter = {
      sendMail: async (options) => {
        const resp = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM
              ? `YourTube <${process.env.EMAIL_FROM}>`
              : options.from,
            to: Array.isArray(options.to) ? options.to : [options.to],
            subject: options.subject,
            ...(options.html ? { html: options.html } : {}),
            ...(options.text ? { text: options.text } : {}),
          }),
          signal: AbortSignal.timeout(8000),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(
            data?.message || `Resend API error (${resp.status})`
          );
        }
        return { messageId: data.id || `resend_${Date.now()}` };
      },
    };
    return cachedTransporter;
  }

  // 3. Nodemailer SMTP (for environments where outbound SMTP port 587/465 is open)
  if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    const port = Number(process.env.EMAIL_PORT) || 587;
    cachedTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || "smtp.gmail.com",
      port,
      secure: port === 465,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
    transporterMode = "smtp";
    return cachedTransporter;
  }

  // Fallback: simulated/test mode transporter when SMTP credentials are not configured
  if (process.env.NODE_ENV === "production") {
    transporterMode = "simulated";
    cachedTransporter = {
      sendMail: async (options) => {
        console.log("=== EMAIL SENT (SIMULATED - NO SMTP CONFIGURED) ===");
        console.log("To:", options.to);
        console.log("Subject:", options.subject);
        return { messageId: "simulated_" + Date.now() };
      },
    };
    return cachedTransporter;
  }

  try {
    const testAccount = await nodemailer.createTestAccount();
    cachedTransporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    transporterMode = "ethereal";
    console.log("✓ Test Ethereal email transporter initialized for:", testAccount.user);
    return cachedTransporter;
  } catch (err) {
    console.warn("Could not create Ethereal account, falling back to console transport:", err.message);
    transporterMode = "simulated";
    cachedTransporter = {
      sendMail: async (options) => {
        console.log("=== EMAIL SENT (SIMULATED) ===");
        console.log("To:", options.to);
        console.log("Subject:", options.subject);
        return { messageId: "simulated_" + Date.now() };
      },
    };
    return cachedTransporter;
  }
};

export const getEmailTransporterMode = () => transporterMode;

/**
 * Generates responsive HTML for subscription confirmation & invoice receipt
 */
export const generateInvoiceHtml = (details) => {
  const {
    userName,
    userEmail,
    plan,
    billingCycle,
    amount,
    currency = "INR",
    orderId,
    paymentId,
    invoiceNumber,
    startDate,
    expiryDate,
    features = [],
  } = details;

  const formattedStart = new Date(startDate).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const formattedExpiry = new Date(expiryDate).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const subtotal = (amount / 1.18).toFixed(2);
  const gst = (amount - Number(subtotal)).toFixed(2);

  const featureItemsHtml = features.length
    ? features.map((f) => `<li style="margin-bottom:6px; color:#374151;">✓ ${f}</li>`).join("")
    : `
      <li style="margin-bottom:6px; color:#374151;">✓ Unlimited streaming access to standard & premium videos</li>
      <li style="margin-bottom:6px; color:#374151;">✓ High-definition offline video downloads</li>
      <li style="margin-bottom:6px; color:#374151;">✓ 100% Ad-Free uninterrupted viewing</li>
      <li style="margin-bottom:6px; color:#374151;">✓ Multi-device streaming support</li>
      <li style="margin-bottom:6px; color:#374151;">✓ Priority streaming bandwidth & courses</li>
    `;

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>YourTube Subscription Confirmation</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f3f4f6; margin: 0; padding: 20px; color: #1f2937; }
    .container { max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); border: 1px solid #e5e7eb; }
    .header { background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); color: #ffffff; padding: 32px 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
    .header p { margin: 8px 0 0 0; opacity: 0.9; font-size: 14px; }
    .badge { display: inline-block; background: rgba(255,255,255,0.2); padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; text-transform: uppercase; margin-top: 10px; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 16px; margin-bottom: 20px; }
    .card { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 24px; }
    .grid { display: table; width: 100%; }
    .col { display: table-cell; width: 50%; vertical-align: top; }
    .meta-label { font-size: 11px; text-transform: uppercase; color: #6b7280; font-weight: 600; letter-spacing: 0.5px; margin-bottom: 4px; }
    .meta-value { font-size: 14px; color: #111827; font-weight: 600; margin-bottom: 12px; }
    .invoice-table { width: 100%; border-collapse: collapse; margin-top: 16px; margin-bottom: 16px; }
    .invoice-table th { text-align: left; padding: 10px; background: #f3f4f6; font-size: 12px; color: #4b5563; border-bottom: 2px solid #e5e7eb; }
    .invoice-table td { padding: 12px 10px; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
    .total-row td { font-weight: 700; font-size: 16px; color: #111827; border-top: 2px solid #111827; border-bottom: none; }
    .features-list { list-style: none; padding-left: 0; margin: 12px 0 0 0; font-size: 14px; }
    .footer { background: #f9fafb; border-top: 1px solid #e5e7eb; padding: 24px; text-align: center; font-size: 12px; color: #6b7280; line-height: 1.5; }
    .support-btn { display: inline-block; background: #dc2626; color: #ffffff !important; padding: 10px 22px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 13px; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>YourTube Premium</h1>
      <p>Official Subscription Confirmation & Payment Receipt</p>
      <div class="badge">${plan} Tier • ${billingCycle.toUpperCase()}</div>
    </div>

    <div class="content">
      <p class="greeting">Hello <strong>${userName || "Creator"}</strong>,</p>
      <p style="color:#4b5563; line-height:1.5;">Thank you for subscribing to <strong>YourTube ${plan} Plan</strong>. Your payment was successfully processed, and all your premium features have been immediately activated on your account.</p>

      <!-- Subscription Meta Box -->
      <div class="card">
        <div class="grid">
          <div class="col">
            <div class="meta-label">Invoice Number</div>
            <div class="meta-value">${invoiceNumber}</div>

            <div class="meta-label">Razorpay Payment ID</div>
            <div class="meta-value" style="font-family:monospace; font-size:12px;">${paymentId}</div>

            <div class="meta-label">Order ID</div>
            <div class="meta-value" style="font-family:monospace; font-size:12px;">${orderId}</div>
          </div>
          <div class="col">
            <div class="meta-label">Subscription Start Date</div>
            <div class="meta-value">${formattedStart}</div>

            <div class="meta-label">Validity Expiry Date</div>
            <div class="meta-value" style="color:#059669;">${formattedExpiry}</div>

            <div class="meta-label">Status</div>
            <div class="meta-value" style="color:#059669;">Active & Verified ✓</div>
          </div>
        </div>
      </div>

      <!-- Invoice Breakdown -->
      <h3 style="font-size:15px; margin-bottom:8px; color:#111827;">Payment Summary</h3>
      <table class="invoice-table">
        <thead>
          <tr>
            <th>Description</th>
            <th>Billing Cycle</th>
            <th style="text-align:right;">Amount (${currency})</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>YourTube ${plan} Plan Subscription</strong><br/><span style="font-size:11px; color:#6b7280;">Valid from ${formattedStart} to ${formattedExpiry}</span></td>
            <td style="text-transform:capitalize;">${billingCycle}</td>
            <td style="text-align:right;">₹${subtotal}</td>
          </tr>
          <tr>
            <td colspan="2" style="text-align:right; color:#6b7280; font-size:13px;">Applicable GST (18%)</td>
            <td style="text-align:right; font-size:13px;">₹${gst}</td>
          </tr>
          <tr class="total-row">
            <td colspan="2" style="text-align:right;">Total Paid:</td>
            <td style="text-align:right; color:#dc2626;">₹${Number(amount).toLocaleString("en-IN")}</td>
          </tr>
        </tbody>
      </table>

      <!-- Active Plan Features -->
      <div class="card" style="margin-top:24px; background:#fffbf0; border-color:#fde68a;">
        <h4 style="margin:0 0 10px 0; font-size:14px; color:#92400e;">✨ Your Unlocked Premium Features</h4>
        <ul class="features-list">
          ${featureItemsHtml}
        </ul>
      </div>

      <!-- Support Details -->
      <div style="margin-top:28px; text-align:center; padding:16px; background:#f9fafb; border-radius:8px;">
        <p style="margin:0; font-size:13px; color:#4b5563;">Need help with your subscription or have questions about your billing?</p>
        <p style="margin:4px 0; font-size:13px; color:#111827;"><strong>Email:</strong> support@yourtube.com | <strong>Toll-Free Helpline:</strong> +91 1800-YOUR-TUBE</p>
        <a href="mailto:support@yourtube.com" class="support-btn">Contact Priority Support</a>
      </div>
    </div>

    <div class="footer">
      <p style="margin:0 0 6px 0;">This email serves as an official tax invoice and payment receipt for your records.</p>
      <p style="margin:0;">&copy; ${new Date().getFullYear()} YourTube Inc. 123 Streamway Blvd, Bangalore, KA, India. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
};

/**
 * Sends confirmation email with full receipt & invoice details
 */
export const sendSubscriptionConfirmationEmail = async (details) => {
  try {
    const transporter = await createTransporter();
    const html = generateInvoiceHtml(details);

    const mailOptions = {
      from: `"YourTube Subscriptions" <${process.env.EMAIL_FROM || "no-reply@yourtube.com"}>`,
      to: details.userEmail,
      subject: `Subscription Confirmed: YourTube ${details.plan} Plan (Invoice: ${details.invoiceNumber})`,
      html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log("✓ Subscription confirmation email dispatched:", info.messageId);

    const previewUrl = nodemailer.getTestMessageUrl ? nodemailer.getTestMessageUrl(info) : null;
    if (previewUrl) {
      console.log("✓ Ethereal email preview URL:", previewUrl);
    }

    return {
      success: true,
      messageId: info.messageId,
      previewUrl,
      emailHtml: html,
    };
  } catch (error) {
    console.error("Failed to dispatch subscription confirmation email:", error.message);
    // Don't crash payment verification if email transport encounters issue
    return {
      success: false,
      error: error.message,
      emailHtml: generateInvoiceHtml(details),
    };
  }
};
