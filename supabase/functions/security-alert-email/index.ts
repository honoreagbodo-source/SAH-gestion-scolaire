// Supabase Edge Function : Envoi d'alertes de sécurité par email au créateur
// Variables d'environnement requises dans Supabase (Edge Functions > Secrets) :
//   - RESEND_API_KEY       : Clé API Resend (envoi d'emails transactionnels)
//   - ALERT_EMAIL_TO       : Email du créateur (ex: honoreagbodo@gmail.com)
//   - ALERT_EMAIL_FROM     : Expéditeur validé dans Resend (ex: securite@sah-ecole.com)
//   - ALERT_WEBHOOK_SECRET : Jeton secret partagé avec le Database Webhook Supabase

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://sah-ecole.com",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sah-webhook-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const webhookSecret = Deno.env.get("ALERT_WEBHOOK_SECRET") ?? "";
    const providedSecret = req.headers.get("x-sah-webhook-secret") ?? "";

    if (!webhookSecret || !timingSafeEqual(webhookSecret, providedSecret)) {
      return new Response(JSON.stringify({ error: "Requête non autorisée." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
    const recipient = Deno.env.get("ALERT_EMAIL_TO") ?? "";
    const sender = Deno.env.get("ALERT_EMAIL_FROM") ?? "SAH Securite <onboarding@resend.dev>";

    if (!resendKey || !recipient) {
      return new Response(
        JSON.stringify({ error: "Configuration email incomplète (secrets manquants)." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const payload = await req.json();
    const record = payload?.record ?? payload ?? {};

    const severity = String(record.severity ?? "warning").toLowerCase();
    // On envoie un email uniquement pour les alertes warning / high / critical
    if (!["warning", "high", "critical", "error"].includes(severity)) {
      return new Response(JSON.stringify({ skipped: true, reason: "low_severity" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const alertType = escapeHtml(record.alert_type ?? "ALERTE_SECURITE");
    const title = escapeHtml(record.title ?? "Alerte de sécurité SAH Gestion Scolaire");
    const description = escapeHtml(record.description ?? "");
    const createdAt = escapeHtml(record.created_at ?? new Date().toISOString());
    const userEmail = escapeHtml(record.user_email ?? "inconnu");
    const ecoleId = escapeHtml(record.ecole_id ?? "non précisé");

    const badgeColor = severity === "critical" ? "#B91C1C" : severity === "high" ? "#C2410C" : "#B45309";
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #E5E7EB;border-radius:12px;color:#0F172A;">
        <div style="display:inline-block;padding:4px 10px;border-radius:6px;background:${badgeColor};color:#FFFFFF;font-size:12px;font-weight:700;text-transform:uppercase;">
          ${escapeHtml(severity)} — ${alertType}
        </div>
        <h2 style="margin:16px 0 8px;font-size:20px;">${title}</h2>
        <p style="margin:0 0 16px;color:#334155;line-height:1.5;">${description}</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;background:#F8FAFC;border-radius:8px;">
          <tr><td style="padding:8px 12px;color:#64748B;">Date</td><td style="padding:8px 12px;font-weight:600;">${createdAt}</td></tr>
          <tr><td style="padding:8px 12px;color:#64748B;">Compte concerné</td><td style="padding:8px 12px;font-weight:600;">${userEmail}</td></tr>
          <tr><td style="padding:8px 12px;color:#64748B;">Établissement</td><td style="padding:8px 12px;font-weight:600;">${ecoleId}</td></tr>
        </table>
        <p style="margin:20px 0 0;font-size:13px;color:#64748B;">
          Connectez-vous à votre espace créateur &rarr; <strong>SAH Security Center</strong> pour vérifier et traiter cette alerte.
        </p>
      </div>
    `;

    const resendResp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: sender,
        to: [recipient],
        subject: `[SAH Sécurité - ${severity.toUpperCase()}] ${String(record.title ?? alertType).slice(0, 120)}`,
        html,
      }),
    });

    if (!resendResp.ok) {
      const errText = await resendResp.text();
      console.error("Erreur Resend:", resendResp.status, errText);
      return new Response(JSON.stringify({ error: "Échec de l'envoi email." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ sent: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Erreur security-alert-email:", err);
    return new Response(JSON.stringify({ error: "Erreur interne." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
