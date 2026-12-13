import { describe, expect, test } from "bun:test";
import { deriveDraftPanel } from "@lazurio/repository-db";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Locale } from "../src/i18n/locale.ts";
import { type AppData, detailKey } from "../src/ui/App.tsx";
import { englishModel } from "../src/ui/components/DraftCard.tsx";
import { LocaleContext } from "../src/ui/i18n.tsx";
import { CustomerListPage } from "../src/ui/pages/CustomerListPage.tsx";
import { CustomerPage } from "../src/ui/pages/CustomerPage.tsx";
import { ImportPage } from "../src/ui/pages/ImportPage.tsx";
import { ItemListPage } from "../src/ui/pages/ItemListPage.tsx";
import { ItemPage } from "../src/ui/pages/ItemPage.tsx";
import { NewQuotePage } from "../src/ui/pages/NewQuotePage.tsx";
import { OverviewPage } from "../src/ui/pages/OverviewPage.tsx";
import { QuoteDetailPage } from "../src/ui/pages/QuoteDetailPage.tsx";
import { QuoteEditPage } from "../src/ui/pages/QuoteEditPage.tsx";
import { QuoteListPage } from "../src/ui/pages/QuoteListPage.tsx";
import { SettingsPage } from "../src/ui/pages/SettingsPage.tsx";
import { href, parseRoute } from "../src/ui/routes.ts";
import { followWriteStatus, statusRetryDelay, WriteContext } from "../src/ui/write.tsx";
import { emptyData, sampleData } from "./support/seed.ts";

const TODAY = "2026-11-06";

function appData(locale: Locale, start: "sample" | "empty" = "sample"): AppData {
  const sample = start === "empty" ? emptyData(locale) : sampleData(locale);
  const stored = <T,>(value: T) => ({ value, revision: "r" });
  return {
    settings: stored(sample.settings),
    categories: sample.categories.map(stored),
    items: sample.items.map(stored),
    customers: sample.customers.map(stored),
    quotes: sample.quotes.map(stored),
  };
}

/** A page as a person with the writer sees it, unless `canWrite` says otherwise. */
function render(locale: Locale, node: ReactNode, canWrite: boolean | null = true): string {
  return renderToStaticMarkup(
    <LocaleContext.Provider value={locale}>
      <WriteContext.Provider value={canWrite}>{node}</WriteContext.Provider>
    </LocaleContext.Provider>,
  );
}

const changed = async () => {};

/** Every page over the example data of a language. */
function pages(locale: Locale): Record<string, string> {
  const data = appData(locale);
  const prefix = locale === "en" ? "Q" : "NAB";
  return {
    overview: render(locale, <OverviewPage data={data} today={TODAY} />),
    quotes: render(locale, <QuoteListPage data={data} status={null} today={TODAY} />),
    newQuote: render(locale, <NewQuotePage data={data} onChanged={changed} />),
    detail: render(
      locale,
      <QuoteDetailPage
        data={data}
        id={`${prefix}-2026-0004-v1`}
        onChanged={changed}
        today={TODAY}
      />,
    ),
    sent: render(
      locale,
      <QuoteDetailPage
        data={data}
        id={`${prefix}-2026-0002-v2`}
        onChanged={changed}
        today={TODAY}
      />,
    ),
    edit: render(
      locale,
      <QuoteEditPage data={data} id={`${prefix}-2026-0004-v1`} onChanged={changed} />,
    ),
    items: render(
      locale,
      <ItemListPage data={data} category={null} onChanged={changed} today={TODAY} />,
    ),
    item: render(
      locale,
      <ItemPage data={data} code="NAB-ZIDLE-ERGO" onChanged={changed} today={TODAY} />,
    ),
    newItem: render(locale, <ItemPage data={data} code={null} onChanged={changed} today={TODAY} />),
    import: render(locale, <ImportPage data={data} onChanged={changed} today={TODAY} />),
    customers: render(locale, <CustomerListPage data={data} />),
    customer: render(locale, <CustomerPage data={data} id="C-0002" onChanged={changed} />),
    settings: render(locale, <SettingsPage data={data} onChanged={changed} today={TODAY} />),
  };
}

describe("routes", () => {
  test("every page round-trips through its hash", () => {
    for (const route of [
      { page: "overview" },
      { page: "quotes", status: null },
      { page: "quotes", status: "sent" },
      { page: "new-quote" },
      { page: "quote", id: "NAB-2026-0002-v2" },
      { page: "edit-quote", id: "NAB-2026-0004-v1" },
      { page: "items", category: null },
      { page: "items", category: "nabytek" },
      { page: "new-item" },
      { page: "item", code: "NAB-ZIDLE-ERGO" },
      { page: "import" },
      { page: "customers" },
      { page: "new-customer" },
      { page: "customer", id: "C-0001" },
      { page: "settings" },
      { page: "draft" },
    ] as const) {
      expect(parseRoute(href(route))).toEqual(route);
    }
    expect(parseRoute("#/nowhere/at/all").page).toBe("not-found");
  });
});

describe("pages in Czech", () => {
  const html = pages("cs");

  test("the overview, the list and the detail of a quote", () => {
    expect(html.overview).toContain("Přehled");
    expect(html.overview).toContain("ds-band");
    expect(html.overview).toContain("Čekají na odpověď");
    expect(html.quotes).toContain("NAB-2026-0002");
    expect(html.detail).toContain("Kontrola před odesláním");
    expect(html.detail).toContain("Není v ceníku");
    expect(html.sent).toContain("55 296,70 Kč");
    expect(html.sent).toContain("Upravit jako novou verzi");
    expect(html.edit).toContain("Uložit koncept");
  });

  test("the price list with the price history", () => {
    expect(html.items).toContain("Ergonomická kancelářská židle");
    expect(html.item).toContain("Historie cen");
    expect(html.item).toContain("6 490,00 Kč");
  });
});

describe("a quote as a document beside its state", () => {
  test("the detail shows the document the customer gets and the next step", () => {
    const html = pages("cs");
    expect(html.sent).toContain('class="doc"');
    expect(html.sent).toContain("quote-steps");
    expect(html.sent).toContain("E-mail pro zákazníka");
    expect(html.sent).toContain("Upravit jako novou verzi");
  });

  test("the list sums the money in each state and leads with the customer", () => {
    const html = pages("cs");
    expect(html.quotes).toContain("status-tile");
    expect(html.quotes).toContain("Zákazník a předmět");
    expect(html.quotes).toContain('aria-current="page"');
  });
});

describe("Getting started on the overview", () => {
  test("an empty start shows every step with its place and its sentence for the agent", () => {
    const html = render("cs", <OverviewPage data={appData("cs", "empty")} today={TODAY} />);
    expect(html).toContain("Začínáme s Cenovými nabídkami");
    expect(html).toContain("0 z 5");
    for (const step of [
      "Údaje vaší firmy",
      "Ceník",
      "Zákazníci",
      "První nabídka",
      "Pošta a agent",
    ]) {
      expect(html).toContain(step);
    }
    expect(html).toContain('href="#/settings"');
    expect(html).toContain('data-ds-copy="Nahrál jsem ceník do Souborů.');
  });

  test("a step ticks itself off by the data, and a finished list does not show", () => {
    const empty = appData("en", "empty");
    const one = render(
      "en",
      <OverviewPage data={{ ...empty, customers: appData("en").customers }} today={TODAY} />,
    );
    expect(one).toContain("1 of 5");
    expect(render("en", <OverviewPage data={appData("en")} today={TODAY} />)).not.toContain(
      "Getting started with Quotes",
    );
  });
});

describe("pages in English", () => {
  const html = pages("en");

  test("say the same in English", () => {
    expect(html.overview).toContain("Overview");
    expect(html.overview).toContain("Waiting for an answer");
    expect(html.sent).toContain("CZK 55,296.70");
    expect(html.sent).toContain("Edit as a new version");
    expect(html.detail).toContain("Check before sending");
    expect(html.item).toContain("Price history");
    expect(html.settings).toContain("VAT rates");
  });

  test("mix no Czech into an English screen", () => {
    // Labels, hints, placeholders and accessible names included.
    for (const [page, markup] of Object.entries(html)) {
      expect({ page, czech: markup.match(/[ěščřžýáíéůúťďňĚŠČŘŽÝÁÍÉŮÚ]+/g) ?? [] }).toEqual({
        page,
        czech: [],
      });
    }
  });
});

describe("the Draft & Publish card in English", () => {
  test("keeps the engine's state and actions and words them in English", () => {
    const model = deriveDraftPanel({
      status: {
        state: "draft",
        branch: "v3",
        ahead: 0,
        behind: 0,
        dirtyPaths: ["data/items/A.yaml"],
        head: null,
        conflict: false,
        fetched: true,
      },
      revision: "r1",
    });
    const english = englishModel(model);
    expect(english.tone).toBe("draft");
    expect(english.pill).toBe("Draft");
    expect(english.headline).toBe("One change waits to be published.");
    expect(english.actions.map((action) => [action.kind, action.label, action.enabled])).toEqual([
      ["publish", "Publish all", true],
      ["discard_draft", "Discard all", true],
    ]);
    expect(english.revision).toBe("r1");
  });
});

describe("the one writer rule on the page", () => {
  const data = appData("en");
  for (const canWrite of [false, null]) {
    test(`a copy ${canWrite === false ? "that may not write" : "not yet known to write"} offers no change`, () => {
      const shown = [
        render("en", <OverviewPage data={data} today={TODAY} />, canWrite),
        render("en", <QuoteListPage data={data} status={null} today={TODAY} />, canWrite),
        render(
          "en",
          <QuoteDetailPage data={data} id="Q-2026-0004-v1" onChanged={changed} today={TODAY} />,
          canWrite,
        ),
        render(
          "en",
          <QuoteDetailPage data={data} id="Q-2026-0002-v2" onChanged={changed} today={TODAY} />,
          canWrite,
        ),
        render("en", <CustomerListPage data={data} />, canWrite),
        render("en", <ItemListPage data={data} category={null} onChanged={changed} />, canWrite),
      ].join("\n");
      for (const write of ["#/quotes/new", "/edit", "#/new-item", "#/import", "#/customers/new"])
        expect(shown).not.toContain(write);
      expect(shown).not.toContain("Edit as a new version");
      expect(shown).not.toContain("<h2>State of the quote</h2>");
      expect(shown).not.toContain('type="submit"');
    });
  }

  test("a record's form shows its fields disabled and no save", () => {
    const html = render(
      "en",
      <ItemPage data={data} code={data.items[0]?.value.code ?? ""} onChanged={changed} />,
      false,
    );
    expect(html).toContain('<fieldset class="form-fieldset" disabled="">');
    expect(html).not.toContain("Save to the draft");
  });
});

describe("the page learns whether it may write", () => {
  test("a passing failure of /api/status is asked again until it answers", async () => {
    const answers: (() => Promise<{ mayWrite?: boolean }>)[] = [
      () => Promise.reject(new Error("offline")),
      () => Promise.reject(new Error("offline")),
      () => Promise.resolve({ mayWrite: true }),
    ];
    const waits: number[] = [];
    const known = await new Promise<boolean>((done) => {
      followWriteStatus(
        () => (answers.shift() ?? (() => Promise.resolve({ mayWrite: false })))(),
        done,
        async (ms) => {
          waits.push(ms);
        },
      );
    });
    expect(known).toBe(true);
    expect(waits).toEqual([1_000, 2_000]);
  });

  test("a stopped page asks no more", async () => {
    let asked = 0;
    const stop = followWriteStatus(
      async () => {
        asked += 1;
        throw new Error("offline");
      },
      () => {
        throw new Error("never known");
      },
      async () => {
        stop();
      },
    );
    await Bun.sleep(10);
    expect(asked).toBe(1);
  });

  test("the pause grows and stays at most 30 s", () => {
    expect([1, 2, 3, 6, 20].map(statusRetryDelay)).toEqual([1_000, 2_000, 4_000, 30_000, 30_000]);
  });
});

describe("an open record's detail on a read-only copy", () => {
  test("a new revision opens it afresh; a copy that writes keeps what is typed", () => {
    expect(detailKey("C-0001", "r1", false)).not.toBe(detailKey("C-0001", "r2", false));
    expect(detailKey("C-0001", "r1", true)).toBe(detailKey("C-0001", "r2", true));
  });

  test("a writer starts a new form when the record arrives, changes identity or loses write access", () => {
    const key = detailKey("new", "r1", true);
    expect(key).not.toBe("new");
    expect(key).not.toBe(detailKey("new", undefined, true));
    expect(key).not.toBe(detailKey("other", "r1", true));
    expect(key).not.toBe(detailKey("new", "r1", false));
  });

  test("opened afresh, its fields show the record as it is now", () => {
    const data = appData("en");
    const [first, ...rest] = data.items;
    if (!first) throw new Error("no item");
    const renamed = {
      ...data,
      items: [
        { ...first, value: { ...first.value, name: "Renamed by a colleague" }, revision: "r2" },
        ...rest,
      ],
    };
    const html = render(
      "en",
      <ItemPage
        key={detailKey(first.value.code, "r2", false)}
        data={renamed}
        code={first.value.code}
        onChanged={changed}
      />,
      false,
    );
    expect(html).toContain('value="Renamed by a colleague"');
  });
});
