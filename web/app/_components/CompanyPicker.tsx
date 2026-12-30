"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { Company } from "@/core/domain/types";
import styles from "./page.module.css";
import StoreLogo from "./StoreLogo";

const MAX_OPTIONS = 50;

type Props = {
  companies: Company[];
  /** The store shown, and the color of its bars. */
  selected?: { id: string; name: string; color: string };
  onPick: (company: Company) => void;
  disabled?: boolean;
};

/** Search for a store. One at a time: picking another replaces it. */
export default function CompanyPicker({ companies, selected, onPick, disabled }: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selectedId = selected?.id;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies
      .filter((c) => c.id !== selectedId)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.id.includes(q))
      .slice(0, MAX_OPTIONS);
  }, [companies, selectedId, query]);

  const choose = (company: Company) => {
    onPick(company);
    setQuery("");
    setActive(0);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && options[active]) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && !disabled;

  return (
    <div className={styles.picker}>
      <div className={styles.pickerField} onClick={() => inputRef.current?.focus()}>
        {selected && (
          <span className={styles.chip}>
            <svg width="14" height="2" aria-hidden="true">
              <rect width="14" height="2" rx="1" fill={selected.color} />
            </svg>
            {selected.name}
          </span>
        )}
        <input
          ref={inputRef}
          className={styles.pickerInput}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && options[active] ? `${listId}-${active}` : undefined}
          aria-label="Choose a store"
          placeholder={disabled ? "Loading stores…" : selected ? "Search for another store…" : "Search stores…"}
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)} // it keeps the focus after a pick, so a second click has to open it
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
      </div>

      {showList && (
        <ul id={listId} role="listbox" className={styles.listbox}>
          {options.length === 0 && <li className={styles.optionEmpty}>No matching stores</li>}
          {options.map((c, i) => (
            <li
              key={c.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={styles.option}
              data-active={i === active || undefined}
              // mousedown, not click: fires before the input's blur closes the list
              onMouseDown={(e) => {
                e.preventDefault();
                choose(c);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className={styles.withLogo}>
                <StoreLogo id={c.id} name={c.name} />
                {c.name}
              </span>
              <span className={styles.optionMeta}>
                {c.id} · {c.emails.toLocaleString()} emails
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
