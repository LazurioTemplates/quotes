import { Alert, Badge, Button } from "design-system/react";
import { useState } from "react";
import { documentPaperCss } from "../../document/document-css.ts";
import { QuoteDocument } from "../../document/QuoteDocument.tsx";
import { calculateQuote } from "../../domain/calculate.ts";
import { checkQuote, readyToSend } from "../../domain/checks.ts";
import { localToday } from "../../domain/common.ts";
import { quoteEmail } from "../../domain/email.ts";
import {
  ACTION_LABELS,
  allowedActions,
  canCreateVersion,
  idOfQuote,
  isPastValidity,
  type QuoteAction,
  STATUS_LABELS,
} from "../../domain/quote.ts";
import type { AppData } from "../App.tsx";
import { api, printUrl } from "../api.ts";
import { ErrorNotice, PageHeader, StatusChip } from "../components/common.tsx";
import { useFormat, useLocale, useT } from "../i18n.tsx";
import { href, navigate } from "../routes.ts";
import { useCanWrite } from "../write.tsx";

export function QuoteDetailPage({
  data,
  id,
  onChanged,
  today = localToday(),
}: {
  data: AppData;
  id: string;
  onChanged: () => Promise<void>;
  today?: string;
}) {
  const t = useT();
  const canWrite = useCanWrite();
  const locale = useLocale();
  const f = useFormat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const stored = data.quotes.find((entry) => idOfQuote(entry.value) === id);
  if (!stored) {
    return (
      <section>
        <PageHeader title={t("Nabídka neexistuje", "This quote does not exist")} />
        <p>
          <a href={href({ page: "quotes", status: null })}>
            {t("Zpět na nabídky", "Back to the quotes")}
          </a>
        </p>
      </section>
    );
  }
  const quote = stored.value;
  const settings = data.settings.value;
  const money = (amount: number) => f.money(amount, quote.currency);
  const totals = calculateQuote(quote, settings);
  const versions = data.quotes
    .map((entry) => entry.value)
    .filter((entry) => entry.number === quote.number)
    .sort((left, right) => left.version - right.version);
  const latest = versions.at(-1);
  const isLatest = latest?.version === quote.version;
  const issues = checkQuote(
    quote,
    {
      settings,
      items: data.items.map((entry) => entry.value),
      customers: data.customers.map((entry) => entry.value),
      versions,
      today,
    },
    f.locale,
  );
  const email = quoteEmail(quote, settings, f.locale);
  const actions = isLatest ? allowedActions(quote) : [];
  const ready = readyToSend(issues);

  async function run(operation: () => Promise<{ value: Parameters<typeof idOfQuote>[0] }>) {
    setBusy(true);
    setError(null);
    try {
      const result = await operation();
      await onChanged();
      const next = idOfQuote(result.value);
      if (next !== id) navigate({ page: "quote", id: next });
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  }
  const act = (action: QuoteAction) => run(() => api.act(id, action, stored.revision));

  async function copyEmail() {
    await navigator.clipboard?.writeText(`${email.subject}\n\n${email.body}`).catch(() => {});
    setCopied(true);
  }

  const past = isLatest && isPastValidity(quote, today);
  const margin = totals.margin;
  const stateLine = (() => {
    if (!isLatest) return null;
    if (quote.status === "draft")
      return ready
        ? t("Koncept je připravený k odeslání.", "The draft is ready to go out.")
        : t("Rozpracovaný koncept.", "A draft in progress.");
    if (quote.status === "sent" && past)
      return t(
        `Platnost skončila ${f.date(quote.valid_until)}. Zákazník se neozval.`,
        `It expired on ${f.date(quote.valid_until)}. The customer did not answer.`,
      );
    if (quote.status === "sent")
      return t(
        `Odesláno ${f.date(quote.sent_at)}. Čeká na odpověď do ${f.date(quote.valid_until)}.`,
        `Sent on ${f.date(quote.sent_at)}. Waiting for an answer until ${f.date(quote.valid_until)}.`,
      );
    return null;
  })();
  const steps: { status: string; label: string }[] = [
    { status: "draft", label: t("Koncept", "Draft") },
    { status: "sent", label: t("Odeslaná", "Sent") },
    {
      status: "end",
      label:
        quote.status === "rejected" || quote.status === "expired"
          ? t.of(STATUS_LABELS[quote.status])
          : t("Přijatá", "Accepted"),
    },
  ];
  const reached = quote.status === "draft" ? 0 : quote.status === "sent" ? 1 : 2;
  const agentEmail = t(
    `Připrav v mé poště koncept e-mailu s cenovou nabídkou ${quote.number} pro ${quote.customer.name} a přilož její PDF. Neodesílej ho, nech ho v konceptech.`,
    `Draft an e-mail in my mail with quote ${quote.number} for ${quote.customer.name} and attach its PDF. Do not send it; leave it in the drafts.`,
  );

  return (
    <section className="quote-page">
      <PageHeader
        eyebrow={
          <>
            <a href={href({ page: "quotes", status: null })}>{t("Nabídky", "Quotes")}</a> /{" "}
            <span className="code-link">{quote.number}</span> ·{" "}
            {t(
              `verze ${quote.version} z ${versions.length}`,
              `version ${quote.version} of ${versions.length}`,
            )}
          </>
        }
        title={quote.title}
        subtitle={`${quote.customer.name} · ${money(totals.payable)} ${t("s DPH", "incl. VAT")}`}
        actions={
          <>
            <Button variant="secondary" href={printUrl(id)} icon="page">
              {t("Tisk a PDF", "Print and PDF")}
            </Button>
            {canWrite && quote.status === "draft" ? (
              <Button variant="primary" icon="edit-pencil" href={href({ page: "edit-quote", id })}>
                {t("Upravit", "Edit")}
              </Button>
            ) : null}
          </>
        }
      />

      <ErrorNotice error={error} />
      {!isLatest && latest ? (
        <Alert tone="info" locale={locale}>
          {t("Toto je starší verze. Platná je", "This is an older version. The current one is")}{" "}
          <a href={href({ page: "quote", id: idOfQuote(latest) })}>
            {t("verze", "version")} {latest.version}
          </a>
          .
        </Alert>
      ) : null}

      <div className="quote-layout">
        <div className="quote-stage">
          <style>{documentPaperCss}</style>
          <div className="quote-paper">
            <QuoteDocument quote={quote} settings={settings} locale={locale} />
          </div>
        </div>

        <aside className="quote-rail">
          <article className="rail-card">
            <ol className="quote-steps" aria-label={t("Stav nabídky", "State of the quote")}>
              {steps.map((step, index) => (
                <li
                  key={step.status}
                  className={index < reached ? "is-done" : index === reached ? "is-now" : undefined}
                  aria-current={index === reached ? "step" : undefined}
                >
                  {step.label}
                </li>
              ))}
            </ol>
            {stateLine ? (
              past ? (
                <Badge tone="warning" plain>
                  {stateLine}
                </Badge>
              ) : (
                <p className="rail-text">{stateLine}</p>
              )
            ) : null}
            {canWrite && (actions.length > 0 || (isLatest && canCreateVersion(quote))) ? (
              <div className="rail-actions">
                {past && canCreateVersion(quote) ? (
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => run(() => api.newVersion(id))}
                  >
                    {t("Nová verze", "New version")}
                  </Button>
                ) : null}
                {actions.map((action) => (
                  <Button
                    key={action}
                    variant={actionVariant(action, past)}
                    busy={busy}
                    disabled={action === "send" && !ready}
                    onClick={() => act(action)}
                  >
                    {t.of(ACTION_LABELS[action])}
                  </Button>
                ))}
                {!past && isLatest && canCreateVersion(quote) ? (
                  <Button
                    variant="quiet"
                    disabled={busy}
                    onClick={() => run(() => api.newVersion(id))}
                  >
                    {t("Upravit jako novou verzi", "Edit as a new version")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {actions.includes("send") ? (
              <p className="rail-note">
                {t(
                  "Nabídku pošlete zákazníkovi sami; označením se verze uzamkne.",
                  "You send the quote yourself; marking it locks the version.",
                )}
              </p>
            ) : null}
          </article>

          {quote.status === "draft" ? (
            <article className="rail-card">
              <h2 className="rail-title">{t("Kontrola před odesláním", "Check before sending")}</h2>
              {issues.length === 0 ? (
                <Badge tone="success" plain>
                  {t("Nabídka je připravená k odeslání.", "The quote is ready to go out.")}
                </Badge>
              ) : (
                <ul className="rail-checks">
                  {issues.map((issue) => (
                    <li key={`${issue.code}:${issue.line ?? ""}`}>
                      <Badge tone={issue.severity === "error" ? "danger" : "warning"} plain>
                        {issue.message}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ) : null}

          <article className="rail-card">
            <h2 className="rail-title">{t("E-mail pro zákazníka", "E-mail for the customer")}</h2>
            <p className="rail-text">
              {email.to ?? t("Zákazník nemá e-mail.", "The customer has no e-mail.")} ·{" "}
              {email.attachment}
            </p>
            <details className="rail-email">
              <summary>{email.subject}</summary>
              <p className="pre">{email.body}</p>
            </details>
            <div className="rail-actions rail-actions--row">
              <Button size="sm" icon="copy" onClick={copyEmail}>
                {copied ? t("Zkopírováno", "Copied") : t("Zkopírovat text", "Copy the text")}
              </Button>
              <Button
                size="sm"
                icon="copy"
                className="ds-start__prompt"
                data-ds-copy={agentEmail}
                onClick={() => navigator.clipboard?.writeText(agentEmail).catch(() => {})}
              >
                {t("Zadat agentovi", "Ask your agent")}
              </Button>
            </div>
          </article>

          {margin || quote.internal_note ? (
            <article className="rail-card">
              <h2 className="rail-title">{t("Jen pro vás", "Only for you")}</h2>
              {margin ? (
                <dl className="rail-facts">
                  <dt>{t("Marže", "Margin")}</dt>
                  <dd className={margin.amount < 0 ? "danger" : undefined}>
                    <b>{money(margin.amount)}</b> · {f.percent(margin.percent)}
                  </dd>
                </dl>
              ) : null}
              {quote.internal_note ? <p className="rail-text pre">{quote.internal_note}</p> : null}
            </article>
          ) : null}

          <article className="rail-card">
            <h2 className="rail-title">{t("Verze", "Versions")}</h2>
            <ul className="rail-versions">
              {versions
                .slice()
                .reverse()
                .map((version) => (
                  <li key={version.version}>
                    <a href={href({ page: "quote", id: idOfQuote(version) })}>
                      {t("Verze", "Version")} {version.version}
                      {version.version === quote.version ? ` · ${t("zobrazená", "shown")}` : ""}
                    </a>
                    <StatusChip status={version.status} />
                  </li>
                ))}
            </ul>
          </article>
        </aside>
      </div>
    </section>
  );
}

/**
 * One action leads, as in invoicing tools: sending a draft, the customer's
 * yes on a quote that is out, a new version once it expired. The rest stay
 * quieter.
 */
function actionVariant(action: QuoteAction, past: boolean): "primary" | "secondary" | "quiet" {
  if (action === "send") return "primary";
  if (past) return action === "expire" ? "secondary" : "quiet";
  if (action === "accept") return "primary";
  if (action === "reject") return "secondary";
  return "quiet";
}
