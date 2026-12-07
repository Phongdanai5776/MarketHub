"use client";

import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { categoryLabel } from "@/lib/i18n/core";
import type { Category } from "@/lib/types";

const historyKey = "markethub.searchHistory";

function readHistory(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(historyKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function SearchBar({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { t, locale } = useI18n("common");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [history, setHistory] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const suggestionId = useId();
  const currentQuery = params.get("q") ?? "";
  const currentCategory = params.get("category") ?? "";
  const previousParams = useRef({ query: currentQuery, category: currentCategory });

  useEffect(() => {
    if (previousParams.current.query !== currentQuery) setQ(currentQuery);
    if (previousParams.current.category !== currentCategory) setCategory(currentCategory);
    previousParams.current = { query: currentQuery, category: currentCategory };
  }, [currentQuery, currentCategory]);

  useEffect(() => {
    setSuggestions([]);
    if (!focused || q.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const query = new URLSearchParams({ q: q.trim(), limit: "6" });
      if (category) query.set("category", category);
      try {
        const response = await fetch(`/api/products?${query}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { items: { title: string }[] };
        if (!controller.signal.aborted) setSuggestions(result.items.map((item) => item.title));
      } catch {
        // Suggestions are optional. The search form remains usable.
      }
    }, 230);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, category, focused]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const p = new URLSearchParams();
    const fields = new FormData(e.currentTarget);
    const term = String(fields.get("q") ?? "").trim();
    const selectedCategory = String(fields.get("category") ?? "");
    if (term) {
      p.set("q", term);
      try {
        localStorage.setItem(historyKey, JSON.stringify([term, ...readHistory().filter((item) => item !== term)].slice(0, 6)));
      } catch {
        // Search also works when browser storage is disabled.
      }
    }
    if (selectedCategory) p.set("category", selectedCategory);
    router.push(`/s?${p.toString()}`);
  };

  return (
    <form action="/s" method="get" onSubmit={submit} className="flex h-10 w-full overflow-hidden rounded-md focus-within:ring-3 focus-within:ring-buy">
      <select
        aria-label={t("search.category")}
        name="category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        className="hidden max-w-40 cursor-pointer border-r border-border bg-secondary px-2 text-xs text-muted-foreground outline-none hover:bg-[#dadada] md:block"
      >
        <option value="">{t("search.all")}</option>
        {categories.map((c) => (
          <option key={c.id} value={c.slug}>
            {categoryLabel(locale, c)}
          </option>
        ))}
      </select>
      <input
        name="q"
        value={q}
        maxLength={200}
        list={suggestionId}
        autoComplete="off"
        aria-label={t("search.submit")}
        onFocus={() => { setFocused(true); setHistory(readHistory()); }}
        onBlur={() => setFocused(false)}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("search.placeholder")}
        className="min-w-0 flex-1 bg-white px-3 text-[15px] text-foreground outline-none"
      />
      <datalist id={suggestionId}>
        {[...new Set([...history, ...suggestions])].map((item) => <option key={item} value={item} />)}
      </datalist>
      <button type="submit" aria-label={t("search.submit")} className="flex w-12 items-center justify-center bg-brand hover:bg-buy">
        <Search className="size-5 text-nav" />
      </button>
    </form>
  );
}
