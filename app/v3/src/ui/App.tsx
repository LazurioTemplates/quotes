import type { DraftPanelInput } from "@lazurio/repository-db";
import { Alert } from "design-system/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Category, Item } from "../domain/catalog.ts";
import type { Customer } from "../domain/customer.ts";
import type { Quote } from "../domain/quote.ts";
import type { Settings } from "../domain/settings.ts";
import { ApiError, api, type Stored, subscribe } from "./api.ts";
import { Layout } from "./components/Layout.tsx";
import { useLocale, useT } from "./i18n.tsx";
import { CustomerListPage } from "./pages/CustomerListPage.tsx";
import { CustomerPage } from "./pages/CustomerPage.tsx";
import { DraftPage } from "./pages/DraftPage.tsx";
import { ImportPage } from "./pages/ImportPage.tsx";
import { ItemListPage } from "./pages/ItemListPage.tsx";
import { ItemPage } from "./pages/ItemPage.tsx";
import { NewQuotePage } from "./pages/NewQuotePage.tsx";
import { OverviewPage } from "./pages/OverviewPage.tsx";
import { QuoteDetailPage } from "./pages/QuoteDetailPage.tsx";
import { QuoteEditPage } from "./pages/QuoteEditPage.tsx";
import { QuoteListPage } from "./pages/QuoteListPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";
import { parseRoute, type Route } from "./routes.ts";
import { type InstalledTools, installTools } from "./tools.ts";
import { followWriteStatus, useCanWrite, WriteContext } from "./write.tsx";

/** Everything the pages read, loaded once and again whenever the data moves. */
export interface AppData {
  settings: Stored<Settings>;
  categories: Stored<Category>[];
  items: Stored<Item>[];
  customers: Stored<Customer>[];
  quotes: Stored<Quote>[];
}

function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const update = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}

export function App() {
  const t = useT();
  const locale = useLocale();
  const route = useHashRoute();
  const [data, setData] = useState<AppData | null>(null);
  const [draft, setDraft] = useState<DraftPanelInput | null>(null);
  const [error, setError] = useState<ApiError | Error | null>(null);
  // The one writer rule for this visitor: `null` until the server said it.
  const [canWrite, setCanWrite] = useState<boolean | null>(null);
  useEffect(() => followWriteStatus(api.status, setCanWrite), []);
  const reloadStatus = useCallback(async () => {
    await api.status().then(
      (status) => setCanWrite(status.mayWrite === true),
      () => {},
    );
  }, []);

  // The tools for agents: the server's, as it lists them for the person now
  // (role and writer mode), in the App's language.
  const installed = useRef<InstalledTools | null>(null);
  useEffect(() => {
    const tools = installTools(locale);
    installed.current = tools;
    return () => {
      installed.current = null;
      tools.remove();
    };
  }, [locale]);
  // Once the server said whether this copy writes for the visitor, or that
  // changed, it lists other tools.
  useEffect(() => {
    if (canWrite !== null) installed.current?.refresh();
  }, [canWrite]);

  const reload = useCallback(async () => {
    try {
      const [settings, categories, items, customers, quotes] = await Promise.all([
        api.settings(),
        api.categories(),
        api.items(),
        api.customers(),
        api.quotes(),
      ]);
      setData({ settings, categories, items, customers, quotes });
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught : new Error(String(caught)));
    }
  }, []);
  const reloadDraft = useCallback(async () => {
    setDraft(await api.draft().catch(() => null));
  }, []);

  useEffect(() => {
    void reload();
    void reloadDraft();
    return subscribe((type) => {
      if (type === "records-changed") {
        void reload();
        void reloadStatus();
      }
      void reloadDraft();
    });
  }, [reload, reloadDraft, reloadStatus]);

  const changed = async () => {
    await Promise.all([reload(), reloadDraft(), reloadStatus()]);
  };

  const quiet =
    error instanceof ApiError &&
    (error.code === "mount_unavailable" || error.code === "settings_missing");
  return (
    <WriteContext.Provider value={canWrite}>
      <Layout route={route} draft={draft}>
        {error ? (
          <Alert
            tone={quiet ? "info" : "danger"}
            live={quiet ? "polite" : "assertive"}
            locale={locale}
          >
            <strong>
              {quiet
                ? t("Data zatím nejsou k dispozici.", "The data is not available yet.")
                : t("Data se nepodařilo načíst.", "The data could not be loaded.")}
            </strong>{" "}
            {error.message}
          </Alert>
        ) : null}
        {data ? <Page route={route} data={data} onChanged={changed} /> : null}
        {!data && !error ? <p className="muted">{t("Načítám…", "Loading…")}</p> : null}
      </Layout>
    </WriteContext.Provider>
  );
}

/**
 * The key of a record's detail page. A copy that writes keeps the page while
 * the record changes, so what the person is typing stays; a copy that may
 * not write shows the record as it is now, so a new revision opens the page
 * afresh with its fields filled from it.
 */
export function detailKey(id: string, revision: string | undefined, canWrite: boolean): string {
  // An absent record has no form yet. A real item code may itself be "new".
  return canWrite && revision !== undefined ? `edit:${id}` : `${id}@${revision ?? ""}`;
}

function Page({
  route,
  data,
  onChanged,
}: {
  route: Route;
  data: AppData;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const canWrite = useCanWrite();
  // A copy that may not write opens no form that only creates or edits; the
  // notice above says why. A quote opens as its detail.
  if (!canWrite) {
    if (route.page === "edit-quote")
      return <QuoteDetailPage key={route.id} data={data} id={route.id} onChanged={onChanged} />;
    if (["new-quote", "new-item", "new-customer", "import"].includes(route.page))
      return <OverviewPage data={data} />;
  }
  switch (route.page) {
    case "overview":
      return <OverviewPage data={data} />;
    case "quotes":
      return <QuoteListPage data={data} status={route.status} />;
    case "new-quote":
      return <NewQuotePage data={data} onChanged={onChanged} />;
    case "quote":
      return <QuoteDetailPage key={route.id} data={data} id={route.id} onChanged={onChanged} />;
    case "edit-quote":
      return <QuoteEditPage key={route.id} data={data} id={route.id} onChanged={onChanged} />;
    case "items":
      return <ItemListPage data={data} category={route.category} onChanged={onChanged} />;
    case "new-item":
      return <ItemPage key="new" data={data} code={null} onChanged={onChanged} />;
    case "item":
      return (
        <ItemPage
          key={detailKey(
            route.code,
            data.items.find((entry) => entry.value.code === route.code)?.revision,
            canWrite,
          )}
          data={data}
          code={route.code}
          onChanged={onChanged}
        />
      );
    case "import":
      return <ImportPage data={data} onChanged={onChanged} />;
    case "customers":
      return <CustomerListPage data={data} />;
    case "new-customer":
      return <CustomerPage key="new" data={data} id={null} onChanged={onChanged} />;
    case "customer":
      return (
        <CustomerPage
          key={detailKey(
            route.id,
            data.customers.find((entry) => entry.value.id === route.id)?.revision,
            canWrite,
          )}
          data={data}
          id={route.id}
          onChanged={onChanged}
        />
      );
    case "settings":
      return <SettingsPage key={data.settings.revision} data={data} onChanged={onChanged} />;
    case "draft":
      return <DraftPage onChanged={onChanged} />;
    case "not-found":
      return (
        <section>
          <h1 className="page-title">{t("Stránka neexistuje", "This page does not exist")}</h1>
          <p>
            <a href="#/">{t("Zpět na přehled", "Back to the overview")}</a>
          </p>
        </section>
      );
  }
}
