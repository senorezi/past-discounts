import type { CSSProperties } from "react";
import { bestOf, cellState, cellText, type Column, type Points } from "@/lib/history";
import type { HistoryStore } from "./DiscountHistory";
import styles from "./history.module.css";
import StoreName from "./StoreName";

export type ChartStore = HistoryStore & { points: Points };

type Props = {
  columns: Column[];
  stores: ChartStore[];
  unit: "month" | "week";
  /** What the columns are together: "2026", "March 2026". */
  place: string;
  /** Only one store, already named on the page: no row headings, taller bars. */
  single: boolean;
  selected?: string;
  onSelect: (key: string) => void;
};

/** "Mar" | "2–8", so a narrow column breaks between them and nowhere else; months shorten to a letter. */
function Label({ column, unit }: { column: Column; unit: Props["unit"] }) {
  if (unit === "month") {
    return (
      <>
        {column.label[0]}
        <span className={styles.wide}>{column.label.slice(1)}</span>
      </>
    );
  }
  const [month, days] = column.label.split(" ");
  return (
    <>
      <span className={styles.labelPart}>{month}</span> <span className={styles.labelPart}>{days}</span>
    </>
  );
}

/** The store's logo and name, above its bars. */
function StoreHead({ store, unit }: { store: ChartStore; unit: Props["unit"] }) {
  // The weeks' chart sits under a heading of its own
  const Heading = unit === "month" ? "h3" : "h4";
  return (
    <Heading className={styles.storeHead}>
      <StoreName {...store} />
    </Heading>
  );
}

/**
 * One row of bars per store, all on the same 0–100% scale at both levels, so a bar is as tall in its
 * month as in its week. Every bar carries its value, so there's no axis and no tooltip. The bars are
 * drawn; one button per column, over every store's row, is what's clicked, tapped or tabbed to. The
 * first store's name is outside the buttons' area, so a shaded column stops below it.
 *
 * A bar rises when it's first drawn (history.module.css). The keys decide when that is: another store,
 * year or month brings new bars; choosing a week keeps them.
 */
export default function HistoryChart({ columns, stores, unit, place, single, selected, onSelect }: Props) {
  const grid = { "--columns": columns.length } as CSSProperties;
  return (
    <div className={styles.chart} data-unit={unit} data-rows={Math.min(stores.length, 3)}>
      {!single && stores.length > 0 && <StoreHead store={stores[0]} unit={unit} />}
      <div className={styles.columns}>
        {stores.map((store, i) => {
          const best = bestOf(columns, store.points);
          const bestKeys = new Set(best?.columns.map((c) => c.key));
          return (
            <div key={store.id} className={styles.store}>
              {!single && i > 0 && <StoreHead store={store} unit={unit} />}
              <div className={styles.plot} style={grid} aria-hidden="true">
                {columns.map((column) => {
                  const state = cellState(column, store.points);
                  const point = store.points[column.key];
                  return (
                    <div
                      key={column.key}
                      className={styles.cell}
                      data-state={state}
                      data-best={bestKeys.has(column.key) || undefined}
                      // On the column, because the bar's height and how far its number rises both come from it
                      style={point ? ({ "--value": point.value / 100 } as CSSProperties) : undefined}
                    >
                      {state === "discount" && point && (
                        <>
                          <span className={styles.value}>
                            {point.value}
                            <span className={styles.percent}>%</span>
                          </span>
                          <span
                            className={styles.bar}
                            data-upto={point.upTo || undefined}
                            style={{ "--series": store.color } as CSSProperties}
                          />
                        </>
                      )}
                      {state === "no-percentage" && <span className={styles.none} />}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className={styles.labels} style={grid} aria-hidden="true">
          {columns.map((column) => (
            <span key={column.key} data-future={column.future || undefined} data-selected={column.key === selected || undefined}>
              <Label column={column} unit={unit} />
            </span>
          ))}
        </div>

        <div className={styles.hits} style={grid} role="group" aria-label={`Highest advertised discount each ${unit} of ${place}`}>
          {columns.map((column) => (
            <button
              key={column.key}
              type="button"
              data-column={column.key}
              disabled={column.future}
              aria-pressed={column.key === selected}
              aria-label={`${column.name}: ${
                single
                  ? cellText(column, stores[0].points)
                  : stores.map((s) => `${s.name} ${cellText(column, s.points)}`).join(", ")
              }`}
              onClick={() => onSelect(column.key)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
