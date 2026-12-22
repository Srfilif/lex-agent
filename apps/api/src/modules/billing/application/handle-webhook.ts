// Procesamiento de webhooks: firma → idempotencia → aplicación.
// Reintentos y duplicados son seguros; fuera-de-orden se resuelve por estado.
import { Inject, Injectable } from '@nestjs/common';
import {
  RequestMeta,
  SECURITY_EVENT_REPOSITORY,
  SecurityEventRepository,
  noEncontrado,
} from '../../identity';
import { Payment } from '../domain/payment';
import {
  BILLING_APPLY_REPOSITORY,
  BillingApplyRepository,
  PAYMENT_REPOSITORY,
  PaymentRepository,
  SUBSCRIPTION_EVENT_REPOSITORY,
  SUBSCRIPTION_REPOSITORY,
  SubscriptionEventRepository,
  SubscriptionRepository,
  WEBHOOK_REPOSITORY,
  WebhookRepository,
} from '../domain/repositories';
import { PAYMENT_PROVIDER, PaymentProvider, ProviderEvent } from './ports';
import { eventoMalformado, firmaWebhookInvalida, pagoInvalido } from './errors';

const PERIOD_DAYS = 30;

@Injectable()
export class HandleWebhook {
  constructor(
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    @Inject(PAYMENT_REPOSITORY) private readonly payments: PaymentRepository,
    @Inject(SUBSCRIPTION_REPOSITORY) private readonly subs: SubscriptionRepository,
    @Inject(WEBHOOK_REPOSITORY) private readonly webhooks: WebhookRepository,
    @Inject(SUBSCRIPTION_EVENT_REPOSITORY) private readonly subEvents: SubscriptionEventRepository,
    @Inject(SECURITY_EVENT_REPOSITORY) private readonly events: SecurityEventRepository,
    @Inject(BILLING_APPLY_REPOSITORY) private readonly billingApply: BillingApplyRepository,
  ) {}

  async execute(
    provider: string,
    rawBody: Buffer,
    signature: string,
    meta: RequestMeta,
  ): Promise<Record<string, unknown>> {
    if (provider !== this.provider.name) throw noEncontrado('proveedor no configurado');
    if (!signature || !this.provider.verifyWebhook(rawBody, signature)) {
      throw firmaWebhookInvalida();
    }
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString('utf8')) as unknown;
    } catch {
      throw eventoMalformado();
    }
    const event = this.provider.parseEvent(payload);
    const seen = await this.webhooks.tryInsert(
      provider,
      event.providerEventId,
      event.type,
      payload as Record<string, unknown>,
    );
    if (seen === 'duplicado') {
      // Auto-sanado: si una entrega previa dejó pago succeeded sin derecho, concede ahora.
      await this.healFromEvent(event);
      return { status: 'duplicado' };
    }
    try {
      const out = await this.apply(event, meta);
      await this.webhooks.markStatus(provider, event.providerEventId, 'processed');
      return out;
    } catch (e) {
      await this.webhooks.markStatus(provider, event.providerEventId, 'failed');
      throw e;
    }
  }

  private async apply(event: ProviderEvent, meta: RequestMeta): Promise<Record<string, unknown>> {
    const payment = await this.payments.findByProviderId(
      this.provider.name,
      event.providerPaymentId,
    );
    if (!payment) throw pagoInvalido('pago desconocido para el proveedor');
    const p = payment.snapshot;
    // No confiar en monto/moneda del evento: deben coincidir con lo cobrado.
    if (p.amountMinor !== event.amountMinor || p.currency !== event.currency) {
      throw pagoInvalido('monto o moneda del evento no coincide');
    }
    if (p.userId !== event.metadata.userId || p.planCode !== event.metadata.planCode) {
      throw pagoInvalido('metadatos del evento no coinciden');
    }
    const now = new Date();
    switch (event.type) {
      case 'payment.succeeded':
        return this.onSucceeded(payment, event, now, meta);
      case 'payment.failed':
        return this.onFailed(payment, event, now, meta);
      case 'refund.succeeded':
        return this.onRefunded(payment, event, now, meta);
      default:
        return { status: 'ignorado' };
    }
  }

  private async onSucceeded(
    pay: Payment,
    event: ProviderEvent,
    now: Date,
    meta: RequestMeta,
  ): Promise<Record<string, unknown>> {
    const s0 = pay.snapshot;
    if (!pay.tryMarkSucceeded(now)) {
      // Ya final: si quedó pagado sin derecho (crash previo), sana.
      if (s0.status === 'succeeded') await this.healIfMissing(s0.userId, s0.planCode, event, now);
      return { status: 'ignorado' }; // ya final (stale/dup)
    }
    // Pago+sub+evento en UNA transacción: o todo aplica o el pago sigue pending.
    const sub = await this.billingApply.applySucceeded({
      paymentId: s0.id,
      userId: s0.userId,
      planCode: s0.planCode,
      until: new Date(now.getTime() + PERIOD_DAYS * 86400 * 1000),
      now,
      providerEventId: event.providerEventId,
    });
    if (!sub) {
      // Carrera: otro worker aplicó primero; verifica el derecho.
      await this.healIfMissing(s0.userId, s0.planCode, event, now);
      return { status: 'ignorado' };
    }
    const s = sub.snapshot;
    await this.events.record({
      userId: s.userId,
      type: 'billing_pago_ok',
      success: true,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { plan: s.planCode },
    });
    return { status: 'ok', subscription: s.id, plan: s.planCode };
  }

  /** Reintento de un evento ya visto: solo sana derechos pendientes, no reaplica. */
  private async healFromEvent(event: ProviderEvent): Promise<void> {
    if (event.type !== 'payment.succeeded') return;
    const payment = await this.payments.findByProviderId(this.provider.name, event.providerPaymentId);
    if (!payment || payment.snapshot.status !== 'succeeded') return;
    const p = payment.snapshot;
    await this.healIfMissing(p.userId, p.planCode, event, new Date());
  }

  /**
   * Concede el plan pagado SOLO si no hay suscripción viva. Nunca degrada:
   * si el usuario ya tiene derecho (o cambió de plan después), no toca nada.
   */
  private async healIfMissing(
    userId: string,
    planCode: string,
    event: ProviderEvent,
    now: Date,
  ): Promise<void> {
    if (await this.subs.findLiveByUser(userId)) return;
    let sub;
    try {
      sub = await this.subs.grant(
        userId,
        planCode,
        new Date(now.getTime() + PERIOD_DAYS * 86400 * 1000),
        now,
      );
    } catch (e) {
      // Carrera entre sanadores: si ya hay viva, listo; si no, el error es real.
      if (await this.subs.findLiveByUser(userId)) return;
      throw e;
    }
    const s = sub.snapshot;
    await this.subEvents.append({
      subscriptionId: s.id,
      userId,
      type: 'pago_ok',
      fromStatus: null,
      toStatus: s.status,
      meta: { healed: true, provider_event: event.providerEventId },
    });
  }

  private async onFailed(
    pay: Payment,
    event: ProviderEvent,
    now: Date,
    meta: RequestMeta,
  ): Promise<Record<string, unknown>> {
    if (!pay.tryMarkFailed(now)) return { status: 'ignorado' }; // succeeded gana a failed
    const f0 = pay.snapshot;
    // Pago+mora+evento en UNA transacción (o todo aplica o el pago sigue pending).
    const fr = await this.billingApply.applyFailed({
      paymentId: f0.id,
      userId: f0.userId,
      subscriptionId: f0.subscriptionId,
      now,
      providerEventId: event.providerEventId,
    });
    if (fr === 'ya') return { status: 'ignorado' };
    await this.events.record({
      userId: pay.snapshot.userId,
      type: 'billing_pago_fallo',
      success: false,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { plan: pay.snapshot.planCode },
    });
    return { status: 'ok' };
  }

  private async onRefunded(
    pay: Payment,
    event: ProviderEvent,
    now: Date,
    meta: RequestMeta,
  ): Promise<Record<string, unknown>> {
    if (!pay.tryMarkRefunded(now)) return { status: 'ignorado' };
    const r0 = pay.snapshot;
    // Pago+auditoría en UNA transacción (acceso hasta fin de periodo, sin corte).
    const rr = await this.billingApply.applyRefunded({
      paymentId: r0.id,
      userId: r0.userId,
      subscriptionId: r0.subscriptionId,
      now,
      providerEventId: event.providerEventId,
    });
    if (rr === 'ya') return { status: 'ignorado' };
    await this.events.record({
      userId: pay.snapshot.userId,
      type: 'billing_reembolso',
      success: true,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { plan: pay.snapshot.planCode },
    });
    return { status: 'ok' };
  }
}
