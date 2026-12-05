import { Band, BandStat, Button, GettingStarted, Icon } from "design-system/react";
import type { ReactNode } from "react";
import { calculateQuote } from "../../domain/calculate.ts";
import { addDays, localToday } from "../../domain/common.ts";
import { idOfQuote, isPastValidity, latestVersions, type Quote } from "../../domain/quote.ts";
import type { AppData } from "../App.tsx";
import { PageHeader, StatusChip } from "../components/common.tsx";
import { startSteps } from "../getting-started.ts";
import { useFormat, useLocale, useT } from "../i18n.tsx";
import { href } from "../routes.ts";
import { useCanWrite } from "../write.tsx";

const ITEMS = {
  cs: { one: "položka", few: "položky", many: "položek" },
  en: { one: "item", other: "items" },
};

export function OverviewPage({ data, today = localToday() }: { data: AppData; today?: string }) {
  const t = useT();
  const locale = useLocale();
  const canWrite = useCanWrite();
  const f = useFormat();
  const settings = data.settings.value;
  const latest = latestVersions(data.quotes.map((entry) => entry.value));
  const payable = (quote: Quote) => calculateQuote(quote, settings).payable;
  const money = (amount: number) => f.money(amount, settings.currency);
  const drafts = latest.filter((quote) => quote.status === "draft");
  const waiting = latest.filter(
    (quote) => quote.status === "sent" && !isPastValidity(quote, today),
  );
  const overdue = latest.filter((quote) => isPastValidity(quote, today));
  const accepted = latest.filter((quote) => quote.status === "accepted");
  const sum = (quotes: readonly Quote[]) =>
    quotes.reduce((total, quote) => total + payable(quote), 0);
  const horizon = addDays(today, 31);
  const active = data.items.filter((entry) => !entry.value.archived);
  const expiring = active.filter(
    (entry) => entry.value.valid_to !== undefined && entry.value.valid_to <= horizon,
  );

  const value = sum(waiting);
  const meta = [
    t.count(waiting.length, WAITING_QUOTES),
    overdue.length > 0 ? t.count(overdue.length, PAST_VALIDITY) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const table = (quotes: readonly Quote[], note: (quote: Quote) => ReactNode, empty: string) =>
    quotes.length === 0 ? (
      <p className="muted small overview-table-empty">{empty}</p>
    ) : (
      <table className="ds-table">
        <thead>
          <tr>
            <th>{t("Nabídka", "Quote")}</th>
            <th>{t("Stav", "Status")}</th>
            <th className="ds-table__num">{t("S DPH", "Incl. VAT")}</th>
          </tr>
        </thead>
        <tbody>
          {quotes.map((quote) => (
            <tr key={idOfQuote(quote)}>
              <td>
                <a className="cell-name" href={href({ page: "quote", id: idOfQuote(quote) })}>
                  {quote.title}
                </a>
                <span className="cell-sub">
                  <span className="code-link">{quote.number}</span> · {quote.customer.name} ·{" "}
                  {note(quote)}
                </span>
              </td>
              <td>
                <StatusChip status={quote.status} />
              </td>
              <td className="ds-table__num">{money(payable(quote))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );

  return (
    <section className="overview-page">
      <PageHeader
        title={t("Přehled", "Overview")}
        subtitle={meta}
        actions={
          canWrite ? (
            <Button variant="primary" icon="plus" href={href({ page: "new-quote" })}>
              {t("Nová nabídka", "New quote")}
            </Button>
          ) : null
        }
      />

      <GettingStarted
        id="quotes-start"
        title={t("Začínáme s Cenovými nabídkami", "Getting started with Quotes")}
        steps={startSteps(data, locale)}
        locale={locale}
      />

      <Band label={t("Nabídky", "Quotes")}>
        <BandStat
          lead
          label={t("Čeká na odpověď zákazníka", "Waiting for the customer")}
          value={money(value)}
          sub={t.count(waiting.length, QUOTES)}
        />
        <BandStat
          tile
          label={t("Rozpracované koncepty", "Drafts in progress")}
          value={money(sum(drafts))}
          sub={t.count(drafts.length, QUOTES)}
        />
        <BandStat
          tile
          label={t("Přijaté", "Accepted")}
          value={money(sum(accepted))}
          sub={t.count(accepted.length, QUOTES)}
        />
      </Band>

      {overdue.length > 0 ? (
        <section className="ds-table-wrap overview-table">
          <h2 className="overview-table-title">
            {t("Po platnosti", "Past their validity")} <span>{overdue.length}</span>
          </h2>
          {table(
            overdue,
            (quote) =>
              t(
                `platila do ${f.date(quote.valid_until)}`,
                `was valid until ${f.date(quote.valid_until)}`,
              ),
            "",
          )}
        </section>
      ) : null}

      <div className="overview-tables">
        <section className="ds-table-wrap overview-table">
          <h2 className="overview-table-title">
            {t("Čekají na odpověď", "Waiting for an answer")} <span>{waiting.length}</span>
          </h2>
          {table(
            waiting,
            (quote) =>
              t(
                `platí do ${f.date(quote.valid_until)}`,
                `valid until ${f.date(quote.valid_until)}`,
              ),
            t("Žádná odeslaná nabídka nečeká.", "No quote that went out is waiting."),
          )}
        </section>
        <section className="ds-table-wrap overview-table">
          <h2 className="overview-table-title">
            {t("Rozpracované koncepty", "Drafts in progress")} <span>{drafts.length}</span>
          </h2>
          {table(
            drafts,
            (quote) =>
              t(`upraveno ${f.date(quote.updated_at)}`, `edited ${f.date(quote.updated_at)}`),
            t("Žádný koncept.", "No draft."),
          )}
        </section>
      </div>

      <section className="ds-card overview-pricebook">
        <div className="ds-section-head">
          <h2 className="ds-section-head__title">{t("Ceník", "Price list")}</h2>
          <a className="section-link" href={href({ page: "items", category: null })}>
            {t("Otevřít ceník", "Open the price list")}
            <Icon name="arrow-right" size="sm" />
          </a>
        </div>
        <p className="muted">
          {t.count(active.length, ITEMS)} · {t.count(data.categories.length, CATEGORIES)}
          {expiring.length > 0
            ? ` · ${t(
                `cena končí u ${t.count(expiring.length, ITEMS)}`,
                `a price ends for ${t.count(expiring.length, ITEMS)}`,
              )}`
            : ""}
        </p>
      </section>
    </section>
  );
}

const QUOTES = {
  cs: { one: "nabídka", few: "nabídky", many: "nabídek" },
  en: { one: "quote", other: "quotes" },
};

const WAITING_QUOTES = {
  cs: {
    one: "nabídka čeká na odpověď",
    few: "nabídky čekají na odpověď",
    many: "nabídek čeká na odpověď",
  },
  en: { one: "quote waiting for an answer", other: "quotes waiting for an answer" },
};

const PAST_VALIDITY = {
  cs: { one: "po platnosti", few: "po platnosti", many: "po platnosti" },
  en: { one: "past its validity", other: "past their validity" },
};

const CATEGORIES = {
  cs: { one: "kategorie", few: "kategorie", many: "kategorií" },
  en: { one: "category", other: "categories" },
};
