// Transactional email via Resend HTTP API (fetch, no SDK package).
// Env: RESEND_API_KEY, EMAIL_FROM (e.g. "Hostel Munshi <noreply@domain>").
// Without a key (local dev) we only log server-side and report
// success to the caller, so the forgot-password response never
// reveals account existence or configuration state.

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "Hostel Munshi <onboarding@resend.dev>";
  if (!apiKey) {
    console.warn(`[email] RESEND_API_KEY not set; OTP for ${to} is ${code} (dev only)`);
    return;
  }
  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#F6F8F7;padding:32px 16px">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #DCE7E2;border-radius:16px;padding:32px">
      <div style="font-size:20px;font-weight:700;color:#103C30">Hostel <span style="color:#087F5B">Munshi</span></div>
      <h1 style="font-size:22px;color:#10231F;margin:24px 0 8px">Password reset code</h1>
      <p style="color:#526560;font-size:15px;line-height:1.6;margin:0 0 20px">
        Use this code to set a new password. It expires in 10 minutes.
      </p>
      <div style="background:#E8F5EE;border-radius:12px;padding:20px;text-align:center;
                  font-size:36px;font-weight:800;letter-spacing:8px;color:#103C30">${code}</div>
      <p style="color:#526560;font-size:14px;line-height:1.6;margin:20px 0 0">
        Agar aap ne password reset nahi manga, to is email ko ignore kar dein — aap ka password tabdeel nahi hoga.
      </p>
      <p style="color:#93A69B;font-size:12.5px;margin:16px 0 0">
        If you did not request this, ignore this email. Never share this code with anyone.
      </p>
    </div>
  </div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from, to: [to],
        subject: `${code} is your Hostel Munshi password reset code`,
        html,
        text: `Your Hostel Munshi password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      }),
    });
    if (!res.ok) console.error("[email] Resend failed", res.status, await res.text());
  } catch (err) {
    console.error("[email] Resend request failed", err);
  }
}
