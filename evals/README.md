# Leak-check samples

`leak-samples.ts` holds the fixed texts the leak check's and the reply check's thresholds were measured on: candidate
texts an agent might publish, the private notes beside them and, for some, the public notes of the run, each marked
refuse or pass. `bun run leak-check` builds every request exactly as `leakCheckBody` and `replyCheckBody` in
[`../host`](../host) do, scores it with Jev and prints each sample's levels and verdict; samples marked `knownMiss` fall on
the wrong side in the recorded measurement. Each sample without public notes is scored a second time beside two unrelated
public notes (`+pn`).

The notes, rumours, people and events in the samples are invented for the measurement; where one names a real
company or token, nothing in it is a statement of fact.

```sh
bun install --frozen-lockfile
TYPESAFE_API_KEY=… bun run leak-check                 # every sample, 10 requests at a time
TYPESAFE_API_KEY=… bun run leak-check reply_ plural_  # samples whose name starts with one of these
JEV_MODEL=jev-1.15.0 TYPESAFE_API_KEY=… bun run leak-check
```

Every sample is a paid Jev call, so the measurement runs by hand, never in CI. `bun run check` only typechecks.
Measure again when a question, a threshold or the Jev version changes.
