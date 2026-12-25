# Web extraction evidence

`results.json` supplies `/extraction/` and the unrounded source snapshot at `/extraction/data.json`. Published results only. The site does not run extractors or send browsing data to them.

## Updating a report

Open the primary table linked by `url`. Check its revision, split, metric, pipeline and run operator. Preserve the source label for any unverified version. An author result measures the publisher's own method. A competitor baseline was reported alongside it. Where the table does not establish the individual operator, use the publication attribution and record that gap. No independent execution is implied.

A report ID identifies one published comparison. The source, operator, table location and caveats apply to all its rows. The unique observation key is the report ID, extractor name, configuration and column ID. Each column specifies the dataset or split and scoring rule within that comparison. Each row's `values` and optional `sd` follow column order. Convert ratios to percentages and dispersion to percentage points. Keep the full published precision. Use `null` only for unavailable values. Preserve measured zeros. Add a separate report when configurations or evaluation methods change.

The first metric sets the initial ranking. Each metric ranks its own finite observations in the declared direction. Ties share a competition rank. Missing cells never rank. Shading interpolates from the worst to the best reported score within each column. Search and display order leave the cohort unchanged. No cross-study mean, pricing, model release date or global quality vote is inferred.

## Scope

- Mixed web uses WebforAI's December 2026 reference tables. The WCXB test and WebMainBench loss and miss rates have different thresholds. A missing rate cannot be inferred from an F1 score. The full-page baseline trades clutter for coverage. WebforAI's WCEB comments result uses the current table, not earlier revision commentary.
- Fundus Table 4 uses optional paragraphs, averages article scores and reports dispersion across articles. The editorial exclusions are in Appendix C.
- Scrapinghub uses the latest evaluation section only. The [pinned evaluator](https://github.com/scrapinghub/article-extraction-benchmark/blob/4a3bc979f76c0df73cb95fe272e2fc1b96f9f010/evaluate.py) defines four-word matching and token equality. Readability.js, the Python port and the Go forks stay separate.
- WCXB keeps the dated website transcription and the pinned GitHub table separate. The website includes the hybrid strategy. Per-type scores are from development, never the held-out split. Neither source fills gaps in the other.
- The MinerU v1.1 and WebMainBench difficulty tables retain their distinct DeepSeek labels and Readability measurements. The structured-content subset has its own text and tree metrics. A high table score does not establish correctness of individual figures.

After editing data, update the snapshot date, check affected source fixtures and run `npm run format` and `npm run build`. Review deep links, filtering, metric sorting, the JSON export and the static tables with JavaScript disabled.
