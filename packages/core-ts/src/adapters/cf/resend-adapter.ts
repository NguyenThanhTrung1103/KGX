// Resend REST API Adapter implementing EmailProvider / ResendPort (WP-07 / Phase 2).
// Never logs API keys, recipient emails, or PII; enforces 10s request timeout.
import type { ResendPort } from '../../ports/index.ts';

export interface ResendAdapterConfig {
  apiKey: string;
  fromEmail: string;
  toEmail: string;
  baseUrl?: string;
}

export function createResendEmailAdapter(config: ResendAdapterConfig): ResendPort {
  const endpoint = `${(config.baseUrl ?? 'https://api.resend.com').replace(/\/$/, '')}/emails`;

  async function sendRaw(params: {
    idempotencyKey: string;
    subject: string;
    text: string;
  }): Promise<{ ok: boolean; status: number; hasErrorBody: boolean; providerId?: string }> {
    if (!config.apiKey || !config.fromEmail || !config.toEmail) {
      return { ok: false, status: 500, hasErrorBody: false };
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': params.idempotencyKey
        },
        body: JSON.stringify({
          from: config.fromEmail,
          to: [config.toEmail],
          subject: params.subject,
          text: params.text
        }),
        signal: AbortSignal.timeout(10_000)
      });

      const bodyText = await res.text().catch(() => '');
      let parsed: { id?: string; message?: string; name?: string } | null = null;
      try {
        parsed = bodyText ? (JSON.parse(bodyText) as { id?: string; message?: string; name?: string }) : null;
      } catch {
        parsed = null;
      }

      if (res.ok) {
        return {
          ok: true,
          status: res.status,
          hasErrorBody: false,
          ...(parsed?.id ? { providerId: parsed.id } : {})
        };
      }
      const hasErrorBody = Boolean(parsed && (parsed.message || parsed.name));
      return { ok: false, status: res.status, hasErrorBody };
    } catch {
      return { ok: false, status: 504, hasErrorBody: false };
    }
  }

  return {
    sendContactEmail({ idempotencyKey, leadId, receiptCode }) {
      return sendRaw({
        idempotencyKey,
        subject: `[KGX] Yêu cầu tư vấn mới (${receiptCode})`,
        text: `Đã ghi nhận yêu cầu tư vấn mới.\nMã tiếp nhận: ${receiptCode}\nID: ${leadId}\nVui lòng kiểm tra trong Admin Atelier.`
      });
    },
    sendDigestEmail({ idempotencyKey, backupKey, digest }) {
      return sendRaw({
        idempotencyKey,
        subject: '[KGX] Checkpoint Digest Sao lưu D1',
        text: `Backup key: ${backupKey}\nSHA-256: ${digest}`
      });
    }
  };
}
