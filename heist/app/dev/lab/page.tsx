/*
 * Grader lab — development only.
 *
 * The editor, the three runtimes and the comparison harness need no accounts, no
 * targets in a database and no operator: they take a task, a suite and a seed and
 * return results. This page wires those pieces to the shipped case pools so the
 * grading path can be exercised end to end (including CSP, workers, Pyodide and
 * sql.js) while the database is offline.
 *
 * It is refused outside development, and it never touches MongoDB.
 */
export const metadata = { title: "Grader lab" };

const REFUSAL =
  "The grader lab exists to exercise the editor and the runtimes without an account. " +
  "It is not available outside development.";

export default async function DevLabPage() {
  if (process.env.NODE_ENV === "production") {
    return (
      <main style={{ padding: 40, fontFamily: "monospace" }}>
        <h1>Not available</h1>
        <p>{REFUSAL}</p>
      </main>
    );
  }
  // Imported only on the development branch. `process.env.NODE_ENV` is a
  // build-time constant, so a production bundle drops this import - and with it
  // the reference solutions the lab reads out of scripts/pool-defs-*.mjs. Those
  // answers must never end up in a file a participant can open in devtools.
  const { LabDemo } = await import("@/components/dev/lab-demo");
  return <LabDemo />;
}
