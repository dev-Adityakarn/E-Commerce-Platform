"use client";
import { useActionState, useState } from "react";
import { bulk } from "./actions";
type Result = { row: number; status: string };
export default function ImportForm() {
  const [input, setInput] = useState("");
  const [rows, submit, pending] = useActionState(
    async (previous: Result[], form: FormData) => {
      try {
        return await bulk(previous, form);
      } catch {
        return [
          {
            row: 0,
            status:
              "Connection interrupted. Retry with the same row keys to check the outcome.",
          },
        ];
      }
    },
    [],
  );
  return (
    <details className="parcel import-panel">
      <summary>Bulk import</summary>
      <p>
        Enter up to 100 JSON rows with key, variant, sku, price (paise) and
        units. To repair an error, submit just the corrected row with its
        original key.
      </p>
      <form action={submit} className="draft">
        <label>
          Import rows
          <textarea
            name="rows"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            required
            rows={5}
          />
        </label>
        <button
          aria-disabled={pending}
          className="stagebutton"
          onClick={(e) => {
            if (pending) e.preventDefault();
          }}
        >
          Import drafts
        </button>
      </form>
      <div role="status" aria-live="polite" aria-atomic="true">
        {pending ? (
          "Checking rows…"
        ) : (
          <ul className="import-results">
            {rows.map((r) => (
              <li key={r.row}>
                {r.row ? "Row " + r.row + " · " : ""}
                {r.status}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
