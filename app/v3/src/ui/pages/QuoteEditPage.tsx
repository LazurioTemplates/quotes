import { Badge, Button } from "design-system/react";
import { useMemo, useState } from "react";
import { calculateQuote } from "../../domain/calculate.ts";
import type { Item } from "../../domain/catalog.ts";
import {
  formatAmount,
  formatNumber,
  parseMoney,
  parsePercent,
  parseQuantity,
} from "../../domain/money.ts";
import { idOfQuote, nextLineId, type Quote, type QuoteLine } from "../../domain/quote.ts";
import { vatRateById } from "../../domain/settings.ts";
import type { Locale } from "../../i18n/locale.ts";
import type { AppData } from "../App.tsx";
import { api } from "../api.ts";
import { ErrorNotice, Field, fieldErrors, PageHeader } from "../components/common.tsx";
import { Totals } from "../components/Totals.tsx";
import { useFormat, useT } from "../i18n.tsx";
import { href, navigate } from "../routes.ts";

/** The texts of a line's number fields as typed, so `2,` or `1 2` can be on the way to a value. */
interface LineTexts {
  quantity: string;
  unit_price: string;
  discount: string;
}

function textsOf(line: QuoteLine, locale: Locale): LineTexts {
  return {
    quantity: formatNumber(line.quantity, locale),
    unit_price: formatAmount(line.unit_price, locale),
    discount: line.discount_percent ? formatNumber(line.discount_percent, locale) : "",
  };
}

/** The values the texts stand for, or the fields that are not numbers. */
function parsedLine(line: QuoteLine, texts: LineTexts, locale: Locale) {
  const en = locale === "en";
  const quantity = parseQuantity(texts.quantity, locale);
  const price = parseMoney(texts.unit_price, locale);
  const discount = texts.discount.trim() === "" ? 0 : parsePercent(texts.discount, locale);
  const problems: Partial<Record<keyof LineTexts, string>> = {};
  if (quantity === null || quantity <= 0) {
    problems.quantity = en
      ? "a positive number, at most 3 decimals"
      : "kladné číslo, nejvýš 3 desetinná místa";
  }
  if (price === null || price < 0)
    problems.unit_price = en ? "an amount, e.g. 1,290.50" : "částka, např. 1 290,50";
  if (discount === null || discount < 0 || discount > 100)
    problems.discount = en ? "0–100%" : "0–100 %";
  const value: QuoteLine = {
    ...line,
    quantity: quantity && quantity > 0 ? quantity : line.quantity,
    unit_price: price !== null && price >= 0 ? price : line.unit_price,
  };
  delete value.discount_percent;
  if (discount) value.discount_percent = discount;
  return { value, problems };
}

export function QuoteEditPage({
  data,
  id,
  onChanged,
}: {
  data: AppData;
  id: string;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const f = useFormat();
  const locale = f.locale;
  const stored = data.quotes.find((entry) => idOfQuote(entry.value) === id);
  const settings = data.settings.value;
  const [form, setForm] = useState<Quote | null>(() =>
    stored ? structuredClone(stored.value) : null,
  );
  const [texts, setTexts] = useState<Record<string, LineTexts>>(() =>
    Object.fromEntries((stored?.value.lines ?? []).map((line) => [line.id, textsOf(line, locale)])),
  );
  const [discountText, setDiscountText] = useState(
    stored?.value.discount_percent ? formatNumber(stored.value.discount_percent, locale) : "",
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const errors = fieldErrors(error);

  const lines = useMemo(
    () =>
      (form?.lines ?? []).map((line) =>
        parsedLine(line, texts[line.id] ?? textsOf(line, locale), locale),
      ),
    [form, texts, locale],
  );
  const quoteDiscount = discountText.trim() === "" ? 0 : parsePercent(discountText, locale);
  const record: Quote | null = form
    ? (() => {
        const next: Quote = { ...form, lines: lines.map((line) => line.value) };
        delete next.discount_percent;
        if (quoteDiscount) next.discount_percent = quoteDiscount;
        return next;
      })()
    : null;
  const invalid =
    lines.some((line) => Object.keys(line.problems).length > 0) ||
    quoteDiscount === null ||
    quoteDiscount > 100;

  if (!stored || !form || !record) {
    return (
      <section>
        <PageHeader title={t("Nabídka neexistuje", "This quote does not exist")} />
      </section>
    );
  }
  if (stored.value.status !== "draft") {
    return (
      <section>
        <PageHeader title={t("Tuto verzi už měnit nelze", "This version cannot change any more")} />
        <p>
          {t("Nabídka už odešla.", "The quote went out.")}{" "}
          <a href={href({ page: "quote", id })}>{t("Otevřete ji", "Open it")}</a>{" "}
          {t("a vytvořte novou verzi.", "and create a new version.")}
        </p>
      </section>
    );
  }

  const totals = calculateQuote(record, settings);
  const update = (patch: Partial<Quote>) => setForm({ ...form, ...patch });
  const updateLine = (lineId: string, patch: Partial<QuoteLine>) =>
    setForm({
      ...form,
      lines: form.lines.map((line) => {
        if (line.id !== lineId) return line;
        const next = { ...line, ...patch };
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) delete next[key as keyof QuoteLine];
        }
        return next;
      }),
    });
  const updateText = (lineId: string, key: keyof LineTexts, value: string) =>
    setTexts({ ...texts, [lineId]: { ...(texts[lineId] as LineTexts), [key]: value } });
  const addLine = (line: QuoteLine) => {
    setForm({ ...form, lines: [...form.lines, line] });
    setTexts({ ...texts, [line.id]: textsOf(line, locale) });
  };
  const addItem = (item: Item) => {
    const rate = vatRateById(settings, item.vat_rate);
    addLine({
      id: nextLineId(form.lines),
      item_code: item.code,
      name: item.name,
      unit: item.unit,
      quantity: 1,
      unit_price: item.sale_price,
      ...(item.purchase_price === undefined ? {} : { purchase_price: item.purchase_price }),
      vat_percent: rate?.percent ?? 0,
    });
    setSearch("");
  };
  const addFree = () => {
    const rate = vatRateById(settings, settings.default_vat_rate);
    addLine({
      id: nextLineId(form.lines),
      name: "",
      unit: "ks",
      quantity: 1,
      unit_price: 0,
      vat_percent: rate?.percent ?? 0,
    });
  };
  const removeLine = (lineId: string) =>
    setForm({ ...form, lines: form.lines.filter((line) => line.id !== lineId) });
  const moveLine = (index: number, by: number) => {
    const next = [...form.lines];
    const [line] = next.splice(index, 1);
    if (!line) return;
    next.splice(index + by, 0, line);
    setForm({ ...form, lines: next });
  };

  const query = search.trim().toLowerCase();
  const found =
    query.length < 2
      ? []
      : data.items
          .map((entry) => entry.value)
          .filter(
            (item) =>
              !item.archived &&
              (item.code.toLowerCase().includes(query) || item.name.toLowerCase().includes(query)),
          )
          .slice(0, 8);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!stored || !record) return;
    setBusy(true);
    setError(null);
    try {
      await api.saveQuote(id, record, stored.revision);
      await onChanged();
      navigate({ page: "quote", id });
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  }

  const rates = settings.vat_rates;
  return (
    <section>
      <PageHeader
        eyebrow={
          <>
            <a href={href({ page: "quotes", status: null })}>{t("Nabídky", "Quotes")}</a> /{" "}
            <span className="code-link">{form.number}</span> ·{" "}
            {t(`koncept, verze ${form.version}`, `draft, version ${form.version}`)}
          </>
        }
        title={form.title || t("Bez předmětu", "No subject")}
        subtitle={t("Úpravy se uloží jako koncept", "Edits are saved as a draft")}
        actions={
          <>
            <Button variant="secondary" href={href({ page: "quote", id })}>
              {t("Zahodit úpravy", "Drop the edits")}
            </Button>
            <Button variant="primary" type="submit" form="quote-editor" disabled={busy || invalid}>
              {t("Uložit koncept", "Save the draft")}
            </Button>
          </>
        }
      />
      <form className="editor" id="quote-editor" onSubmit={save}>
        <ErrorNotice error={error} />
        <div className="editor-grid">
          <div className="editor-main">
            <article className="ds-card">
              <div className="form-row">
                <Field label={t("Zákazník", "Customer")} error={errors["customer.id"]}>
                  <select
                    value={form.customer.id}
                    onChange={(event) => {
                      const contact = data.customers.find(
                        (entry) => entry.value.id === event.target.value,
                      );
                      if (!contact) return;
                      const { note: _note, ...snapshot } = contact.value;
                      update({ customer: snapshot });
                    }}
                  >
                    {data.customers.map((entry) => (
                      <option key={entry.value.id} value={entry.value.id}>
                        {entry.value.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t("Předmět", "Subject")} error={errors.title}>
                  <input
                    value={form.title}
                    onChange={(event) => update({ title: event.target.value })}
                  />
                </Field>
              </div>
              <div className="form-row">
                <Field label={t("Vystaveno", "Issued")} error={errors.issue_date}>
                  <input
                    type="date"
                    value={form.issue_date}
                    onChange={(event) => update({ issue_date: event.target.value })}
                  />
                </Field>
                <Field label={t("Platí do", "Valid until")} error={errors.valid_until}>
                  <input
                    type="date"
                    value={form.valid_until}
                    onChange={(event) => update({ valid_until: event.target.value })}
                  />
                </Field>
                <Field label={t("Vypracoval(a)", "Prepared by")} error={errors.prepared_by}>
                  <input
                    value={form.prepared_by ?? ""}
                    onChange={(event) => update({ prepared_by: event.target.value || undefined })}
                  />
                </Field>
              </div>
            </article>

            <article className="lines-card">
              <table className="lines-table">
                <caption className="ds-visually-hidden">
                  {t("Položky (ceny bez DPH)", "Lines (prices excl. VAT)")}
                </caption>
                <thead>
                  <tr>
                    <th className="lines-pos">#</th>
                    <th>{t("Položka", "Item")}</th>
                    <th className="lines-num">{t("Množství", "Quantity")}</th>
                    <th className="lines-unit">{t("MJ", "Unit")}</th>
                    <th className="lines-price">{t("Cena/MJ", "Unit price")}</th>
                    <th className="lines-pct">{t("Sleva %", "Discount %")}</th>
                    <th className="lines-vat">{t("DPH", "VAT")}</th>
                    <th className="lines-total">{t("Bez DPH", "Excl. VAT")}</th>
                    <th className="lines-tools">
                      <span className="ds-visually-hidden">{t("Úpravy", "Edits")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {form.lines.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="muted lines-empty">
                        {t(
                          "Zatím žádná položka. Přidejte ji z ceníku nebo jako řádek mimo ceník.",
                          "No line yet. Add one from the price list or as a line outside it.",
                        )}
                      </td>
                    </tr>
                  ) : null}
                  {form.lines.map((line, index) => {
                    const parsed = lines[index];
                    const lineTexts = texts[line.id] ?? textsOf(line, locale);
                    const amounts = totals.lines[index];
                    const problems = Object.values(parsed?.problems ?? {}).filter(Boolean);
                    const name = (field: string) => `${field} ${index + 1}`;
                    return (
                      <tr key={line.id} className={line.to_check ? "is-warning" : undefined}>
                        <td className="lines-pos muted">{index + 1}</td>
                        <td>
                          <input
                            className="ds-input lines-input"
                            aria-label={name(t("Název", "Name"))}
                            value={line.name}
                            onChange={(event) => updateLine(line.id, { name: event.target.value })}
                          />
                          <span className="lines-code">
                            {line.item_code ?? t("mimo ceník", "outside the price list")}
                          </span>
                          {line.to_check ? (
                            <span className="lines-check">
                              <Badge tone="warning" plain>
                                {line.to_check}
                              </Badge>
                              <Button
                                variant="quiet"
                                size="sm"
                                type="button"
                                onClick={() => updateLine(line.id, { to_check: undefined })}
                              >
                                {t("Vyřešeno", "Resolved")}
                              </Button>
                            </span>
                          ) : null}
                          {problems.length > 0 ? (
                            <span className="lines-error">{problems.join(" · ")}</span>
                          ) : null}
                        </td>
                        <td className="lines-num">
                          <input
                            className="ds-input lines-input lines-input--num"
                            inputMode="decimal"
                            aria-label={name(t("Množství", "Quantity"))}
                            aria-invalid={parsed?.problems.quantity ? true : undefined}
                            value={lineTexts.quantity}
                            onChange={(event) =>
                              updateText(line.id, "quantity", event.target.value)
                            }
                          />
                        </td>
                        <td className="lines-unit">
                          <input
                            className="ds-input lines-input"
                            aria-label={name(t("MJ", "Unit"))}
                            value={line.unit}
                            onChange={(event) => updateLine(line.id, { unit: event.target.value })}
                          />
                        </td>
                        <td className="lines-price">
                          <input
                            className="ds-input lines-input lines-input--num"
                            inputMode="decimal"
                            aria-label={name(t("Cena za MJ", "Unit price"))}
                            aria-invalid={parsed?.problems.unit_price ? true : undefined}
                            value={lineTexts.unit_price}
                            onChange={(event) =>
                              updateText(line.id, "unit_price", event.target.value)
                            }
                          />
                        </td>
                        <td className="lines-pct">
                          <input
                            className="ds-input lines-input lines-input--num"
                            inputMode="decimal"
                            placeholder="0"
                            aria-label={name(t("Sleva %", "Discount %"))}
                            aria-invalid={parsed?.problems.discount ? true : undefined}
                            value={lineTexts.discount}
                            onChange={(event) =>
                              updateText(line.id, "discount", event.target.value)
                            }
                          />
                        </td>
                        <td className="lines-vat">
                          <div className="ds-select-wrap">
                            <select
                              className="ds-select lines-input"
                              aria-label={name(t("DPH", "VAT"))}
                              value={line.vat_percent}
                              onChange={(event) =>
                                updateLine(line.id, { vat_percent: Number(event.target.value) })
                              }
                            >
                              {rates.map((rate) => (
                                <option key={rate.id} value={rate.percent}>
                                  {f.percent(rate.percent)}
                                </option>
                              ))}
                              {rates.some((rate) => rate.percent === line.vat_percent) ? null : (
                                <option value={line.vat_percent}>
                                  {f.percent(line.vat_percent)}
                                </option>
                              )}
                            </select>
                          </div>
                        </td>
                        <td className="lines-total">
                          <strong>{f.money(amounts?.net ?? 0, form.currency)}</strong>
                        </td>
                        <td className="lines-tools">
                          <Button
                            variant="quiet"
                            size="sm"
                            icon="nav-arrow-up"
                            iconOnly
                            label={name(t("Posunout nahoru", "Move up"))}
                            disabled={index === 0}
                            onClick={() => moveLine(index, -1)}
                          />
                          <Button
                            variant="quiet"
                            size="sm"
                            icon="nav-arrow-down"
                            iconOnly
                            label={name(t("Posunout dolů", "Move down"))}
                            disabled={index === form.lines.length - 1}
                            onClick={() => moveLine(index, 1)}
                          />
                          <Button
                            variant="quiet"
                            size="sm"
                            icon="trash"
                            iconOnly
                            label={name(t("Odebrat", "Remove"))}
                            onClick={() => removeLine(line.id)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="lines-add">
                <div className="item-search">
                  <input
                    className="ds-input"
                    type="search"
                    placeholder={t(
                      "Přidat z ceníku: kód nebo název",
                      "Add from the price list: a code or a name",
                    )}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label={t("Hledat v ceníku", "Search the price list")}
                  />
                  {found.length > 0 ? (
                    <ul className="search-results">
                      {found.map((item) => (
                        <li key={item.code}>
                          <button
                            type="button"
                            className="search-result"
                            onClick={() => addItem(item)}
                          >
                            <span>{item.name}</span>
                            <span className="code-link">{item.code}</span>
                            <span className="num">
                              {f.money(item.sale_price, settings.currency)} / {item.unit}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : query.length >= 2 ? (
                    <p className="small muted">
                      {t("V ceníku nic takového není.", "Nothing like that is in the price list.")}{" "}
                      <a href={href({ page: "new-item" })}>
                        {t("Založit položku", "Create an item")}
                      </a>
                    </p>
                  ) : null}
                </div>
                <Button variant="secondary" type="button" icon="plus" onClick={addFree}>
                  {t("Řádek mimo ceník", "A line outside the price list")}
                </Button>
              </div>
            </article>

            <article className="ds-card">
              <Field
                label={t("Úvodní text pro zákazníka", "Introduction for the customer")}
                error={errors.introduction}
              >
                <textarea
                  rows={3}
                  value={form.introduction ?? ""}
                  onChange={(event) => update({ introduction: event.target.value || undefined })}
                />
              </Field>
              <Field
                label={t("Podmínky (dodání, platba)", "Terms (delivery, payment)")}
                error={errors.terms}
              >
                <textarea
                  rows={3}
                  value={form.terms ?? ""}
                  onChange={(event) => update({ terms: event.target.value || undefined })}
                />
              </Field>
              <Field
                label={t("Interní poznámka", "Internal note")}
                hint={t(
                  "Jen pro vás a kolegy; do dokumentu se netiskne.",
                  "For you and colleagues only; never printed.",
                )}
                error={errors.internal_note}
              >
                <textarea
                  rows={2}
                  value={form.internal_note ?? ""}
                  onChange={(event) => update({ internal_note: event.target.value || undefined })}
                />
              </Field>
            </article>
          </div>

          <aside className="editor-aside">
            <article className="ds-card sticky">
              <h2>{t("Souhrn", "Summary")}</h2>
              <Field
                label={t("Sleva na celou nabídku %", "Discount on the whole quote %")}
                error={
                  quoteDiscount === null || quoteDiscount > 100 ? t("0–100 %", "0–100%") : undefined
                }
              >
                <input
                  inputMode="decimal"
                  value={discountText}
                  placeholder="0"
                  onChange={(event) => setDiscountText(event.target.value)}
                />
              </Field>
              <Totals
                totals={totals}
                currency={form.currency}
                discountPercent={quoteDiscount ?? 0}
              />
            </article>
          </aside>
        </div>
      </form>
    </section>
  );
}
