import { cellState, cellText, type Column } from "@/lib/history";
import type { ChartStore } from "./HistoryChart";
import styles from "./history.module.css";
import page from "./page.module.css";
import StoreName from "./StoreName";

type Props = {
  columns: Column[];
  stores: ChartStore[];
  unit: "month" | "week";
  selected?: string;
  onSelect: (key: string) => void;
};

/** The chart's values as rows, in the same order. Choosing a row does what choosing its bar does. */
export default function HistoryTable({ columns, stores, unit, selected, onSelect }: Props) {
  return (
    <div className={page.indexWrap}>
      <table className={page.table}>
        <thead>
          <tr>
            <th scope="col">{unit === "month" ? "Month" : "Week"}</th>
            {stores.map((s) => (
              <th key={s.id} scope="col">
                <StoreName {...s} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {columns
            .filter((column) => !column.future)
            .map((column) => (
              <tr key={column.key} data-selected={column.key === selected || undefined}>
                <th scope="row">
                  <button
                    type="button"
                    className={styles.rowLink}
                    data-column={column.key}
                    aria-pressed={column.key === selected}
                    onClick={() => onSelect(column.key)}
                  >
                    {column.name}
                  </button>
                </th>
                {stores.map((s) => (
                  <td key={s.id} className={cellState(column, s.points) === "discount" ? undefined : page.muted}>
                    {cellText(column, s.points)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
