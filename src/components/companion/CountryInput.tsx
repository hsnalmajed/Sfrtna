"use client";

import { useCallback } from "react";
import { COUNTRIES } from "@/lib/countries";
import { searchMatches } from "@/lib/search";
import SuggestInput, { type Suggestion } from "@/components/SuggestInput";
import Icon from "@/components/ui/Icon";
import type { Locale } from "@/lib/types";

/** A country from the site's list, by its Arabic or English name (the visa question). */
export default function CountryInput({
  id,
  locale,
  value,
  onType,
  onPick,
  exclude,
  className,
  placeholder,
  invalid,
  emptyText,
}: {
  id: string;
  locale: Locale;
  value: string;
  onType: (text: string) => void;
  onPick: (code: string, label: string) => void;
  /** A country not to offer (a Saudi passport is not asked about Saudi Arabia). */
  exclude?: string;
  className: string;
  placeholder?: string;
  invalid?: boolean;
  emptyText?: React.ReactNode;
}) {
  const load = useCallback(
    (q: string): Suggestion[] =>
      COUNTRIES.filter((c) => c.code !== exclude && searchMatches([c.nameAr, c.nameEn], q))
        .slice(0, 10)
        .map((c) => ({ key: c.code, title: locale === "ar" ? c.nameAr : c.nameEn, subtitle: locale === "ar" ? c.nameEn : undefined })),
    [locale, exclude],
  );
  return (
    <SuggestInput
      id={id}
      value={value}
      onType={onType}
      onPick={(s) => onPick(s.key, s.title)}
      load={load}
      minChars={2}
      className={className}
      placeholder={placeholder}
      invalid={invalid}
      icon={<Icon name="globe" className="h-4.5 w-4.5" />}
      emptyText={emptyText}
    />
  );
}
