export type Rule = { type: "text" | "integer" | "choice"; choices?: string[] };
export function AttributeFields({
  schema,
  values = {},
}: {
  schema: Record<string, Rule>;
  values?: Record<string, string | number>;
}) {
  return (
    <>
      {Object.entries(schema).map(([key, rule]) => (
        <label key={key}>
          {key}
          {rule.type === "choice" ? (
            <select
              aria-label={key}
              name={"attr:" + key}
              required
              defaultValue={values[key] ?? ""}
            >
              <option value="">Select a value</option>
              {rule.choices?.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          ) : (
            <input
              name={"attr:" + key}
              required
              type={rule.type === "integer" ? "number" : "text"}
              min={rule.type === "integer" ? 0 : undefined}
              max={rule.type === "integer" ? 10000000 : undefined}
              maxLength={120}
              defaultValue={values[key] ?? ""}
            />
          )}
        </label>
      ))}
    </>
  );
}
