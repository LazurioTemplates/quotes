import { Badge, Button, EmptyState, Table } from "design-system/react";
import { useState } from "react";
import { calculateQuote } from "../../domain/calculate.ts";
import { localToday } from "../../domain/common.ts";
import {
  idOfQuote,
  isPastValidity,
  latestVersions,
  QUOTE_STATUSES,
  type Quote,
  type QuoteStatus,
  STATUS_LABELS,
} from "../../domain/quote.ts";
import type { AppData } from "../App.tsx";
import { PageHeader, StatusChip } from "../components/common.tsx";
import { useFormat, useT } from "../i18n.tsx";
import { href } from "../routes.ts";
import { useCanWrite } from "../write.tsx";

export function QuoteListPage({
  data,
  status,
  today = localToday(),
}: {
  data: AppData;
  status: QuoteStatus | null;
  today?: string;
}) {
  const t = useT();
  const canWrite = useCanWrite();
  const f = useFormat();
  const settings = data.settings.value;
  const latest = latestVersions(data.quotes.map((entry) => entry.value));
  const [query, setQuery] = useState("");
  const total = (quotes: readonly Quote[]) =>
    quotes.reduce((sum, quote) => sum + calculateQuote(quote, settings).payable, 0);
  const ofStatus = (value: QuoteStatus | null) =>
    value ? latest.filter((quote) => quote.status === value) : latest;
  const needle = query.trim().toLocaleLowerCase(f.locale);
  const shown = ofStatus(status).filter(
    (quote) =>
      !needle ||
      [quote.customer.name, quote.title, quote.number].some((text) =>
        text.toLocaleLowerCase(f.locale).includes(needle),
      ),
  );
  const waiting = latest.filter(
    (quote) => quote.status === "sent" && !isPastValidity(quote, today),
  );
  const past = latest.filter((quote) => isPastValidity(quote, today));
  const money = (amount: number) => f.money(amount, settings.currency);
  return (
    <section className="quote-list">
      <PageHeader
        title={t("Nabídky", "Quotes")}
        subtitle={[
          t.count(waiting.length, WAITING),
          past.length > 0 ? t.count(past.length, PAST) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          canWrite ? (
            <Button variant="primary" icon="plus" href={href({ page: "new-quote" })}>
              {t("Nová nabídka", "New quote")}
            </Button>
          ) : null
        }
      />
      <nav className="status-tiles" aria-label={t("Stav nabídky", "State of the quote")}>
        {([null, ...QUOTE_STATUSES] as const).map((value) => {
          const quotes = ofStatus(value);
          return (
            <a
              key={value ?? "all"}
              className="status-tile"
              href={href({ page: "quotes", status: value })}
              aria-current={status === value ? "page" : undefined}
            >
              <span className="status-tile-label">
                {value ? (
                  <i className={`status-dot status-dot--${value}`} aria-hidden="true" />
                ) : null}
                {value ? t.of(STATUS_LABELS[value]) : t("Všechny", "All")}
              </span>
              <span className="status-tile-value">{money(total(quotes))}</span>
              <span className="status-tile-count">{t.count(quotes.length, QUOTES)}</span>
            </a>
          );
        })}
      </nav>
      <div className="list-tools">
        <input
          className="ds-input list-search"
          type="search"
          value={query}
          placeholder={t(
            "Hledat zákazníka, předmět nebo číslo",
            "Search a customer, subject or number",
          )}
          aria-label={t("Hledat", "Search")}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          icon="search"
          title={t("Žádná nabídka v tomto stavu.", "No quote in this state.")}
          headingLevel={2}
        />
      ) : (
        <Table id="quotes" caption={t("Nabídky", "Quotes")} hideCaption interactive>
          <thead>
            <tr>
              <th>{t("Zákazník a předmět", "Customer and subject")}</th>
              <th>{t("Číslo", "Number")}</th>
              <th>{t("Stav", "State")}</th>
              <th>{t("Platnost", "Validity")}</th>
              <th className="ds-table__num">{t("S DPH", "Incl. VAT")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((quote) => {
              const id = idOfQuote(quote);
              const expired = isPastValidity(quote, today);
              return (
                <tr key={id}>
                  <td>
                    <a className="cell-name" href={href({ page: "quote", id })}>
                      {quote.customer.name}
                    </a>
                    <span className="cell-sub">{quote.title}</span>
                  </td>
                  <td className="ds-table__nowrap">
                    <span className="code-link">{quote.number}</span>
                    {quote.version > 1 ? <span className="muted"> · v{quote.version}</span> : null}
                  </td>
                  <td className="ds-table__nowrap">
                    <StatusChip status={quote.status} />
                  </td>
                  <td className="ds-table__nowrap">
                    {expired ? (
                      <Badge tone="warning" plain icon={false}>
                        {t(
                          `skončila ${f.date(quote.valid_until)}`,
                          `ended ${f.date(quote.valid_until)}`,
                        )}
                      </Badge>
                    ) : (
                      <span className="muted">
                        {t(`do ${f.date(quote.valid_until)}`, `until ${f.date(quote.valid_until)}`)}
                      </span>
                    )}
                  </td>
                  <td className="ds-table__num">
                    <b>{money(calculateQuote(quote, settings).payable)}</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </section>
  );
}

const QUOTES = {
  cs: { one: "nabídka", few: "nabídky", many: "nabídek" },
  en: { one: "quote", other: "quotes" },
};

const WAITING = {
  cs: { one: "čeká na odpověď", few: "čekají na odpověď", many: "čeká na odpověď" },
  en: { one: "waiting for an answer", other: "waiting for an answer" },
};

const PAST = {
  cs: { one: "po platnosti", few: "po platnosti", many: "po platnosti" },
  en: { one: "past its validity", other: "past their validity" },
};
