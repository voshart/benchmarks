# Web extraction evidence

`results.json` supplies published quality scores. `deployment.json` supplies a separate speed and download snapshot. The page and `/extraction/data.json` include both. The site does not run extractors or send browsing data to them.

## Downloads and speed

The overview joins one representative local deployment per tool after calculating quality. Its version and output mode appear in the tool details. This does not imply that other versions in the quality reports have the same deployment characteristics. Unmeasured cells stay blank. Sorting by download size or speed restores the index rank labels and leaves the quality scores unchanged.

The generic CPU scenario sets Trafilatura 2.3.1 to 50 pages/s as a round planning assumption. For the same input count, a tool's estimate is 50 times the median Trafilatura batch duration divided by the tool's median batch duration. This assumes a uniform change in processor speed. It cannot predict the effects of cache, architecture, runtime, GPU acceleration, page mix or parallelism. The measured profile uses the original Ryzen CPU timings and no scaling.

Each timing record contains three arrays of elapsed milliseconds, empty outputs and errors. They follow one untimed warm-up pass, with files decoded in memory before the run. The median-duration pass supplies the displayed counts and rate. All 181 inputs stay in the denominator, including empty results and errors. Invalid runs with more than 10% exceptions are excluded. An empty extraction can be fast. Speed measures attempts, not successful recoveries.

`downloads.json` records compressed file sizes in bytes. npm tarballs count each distinct installed URL once, including DOM and Markdown helpers. Python totals count downloaded dependency archives in isolated Windows x64 environments. Interpreters, package indexes, caches, build tools and installed expansion are excluded. Rust values are deployment estimates from gzip level 9 on individual local release executables. They are not upstream binaries. Neural entries use exact file metadata at pinned Hub revisions and exclude tokenizers, runtime and other assets. The measurements do not establish RAM usage, executable availability for other platforms or browser bundle size.

See [measurement notes](measurement/README.md) for the local test harness and input provenance.

## Shared-opponent ratings

The overview is the default. Individual reports keep their URL fragments. The JSON export preserves raw `reports` and includes the rating policy, `overview` and `variants`. Each rating row includes source scores, configurations, operators and the selected opponents, outcomes and weights. Ratings use points out of 100. The dataset columns show direct win rates as percentages, with half credit for ties. They describe matchups and do not average into the rating.

Use the [OCR pairwise engine](../../src/assets/js/pairwise-ranking.js) to fit a Bradley–Terry model with a common zero-centered prior of 0.25. For each pair and dataset, compare the first shared protocol, respecting metric direction. A win contributes 1, a tie 0.5 and a loss 0. Missing observations supply no comparison. Each tool divides one unit of weight among its distinct opponents in each family. Each comparison gets the mean of the two allocations. The estimate is 100 times the logistic function of fitted strength. It is relative to a reference tool of strength zero. Round to six decimals before ranking to suppress numerical solver noise. Show one decimal. Only the largest connected group can receive global ratings. Small gaps need caution, especially across studies with few shared tools. The prior follows OCR policy and has not been tuned or independently validated for extraction.

The first panel both tools share in each family's ordered `sources` supplies the comparison. WCXB prefers the site (broader held-out table), then the pinned repository, then the WebforAI comparison. WebMainBench prefers the MinerU full table, then the difficulty report's full column, then WebforAI. A tool may use several reports in the same family against different opponents. Development scores, WCEB (overlaps Scrapinghub), the structured subset and loss diagnostics add no vote.

The overview fits all eligible comparisons but requires two distinct datasets to display a rating. Search, the checkbox and sorting a dataset column reveal single-dataset results. The news and articles view fits just Fundus and Scrapinghub and admits one-dataset ratings because few tools span both. One-dataset ratings and those based entirely on the tool authors' own results are marked provisional. All ratings are estimates. Opponents counts unique tools across all selected comparisons.

Evidence filters rebuild the comparison graph before fitting. “Exclude self-tests” removes observations marked `Author` and retains competitor and unknown-operator results. “Independent only” requires explicit `Independent` attribution on both observations, supported by verified execution evidence. No report in the current snapshot establishes that status. Never infer independence from a baseline label. In both scopes the original source tables remain available without filtering. Search, display sorting, speed and download sizes do not change the fit.

The explicit `tool` field groups published results at project level across builds. It makes no claim that builds are equivalent. Require a unique tool within each panel. Omit the field for ineligible variants, including comments and lite presets when a default run exists. Keep different model checkpoints, pipelines and language ports separate. Preserve both reports when they disagree. MinerU's [Readability adapter](https://github.com/opendatalab/MinerU-HTML/blob/4bdce7cafab44bfeba0b40f53714fe83daefcfd8/eval_baselines/baselines/readability.py) and [dependency list](https://github.com/opendatalab/MinerU-HTML/blob/4bdce7cafab44bfeba0b40f53714fe83daefcfd8/baselines.txt) identify the Python port. Its [justText adapter](https://github.com/opendatalab/MinerU-HTML/blob/4bdce7cafab44bfeba0b40f53714fe83daefcfd8/eval_baselines/baselines/justtext.py) calls jusText. Other unverified Readability identities remain separate.

## Updating a report

Open the primary table linked by `url`. Check its revision, split, metric, pipeline and run operator. Preserve the source label for any unverified version. An author result measures the publisher's own method. A competitor baseline was reported alongside it. Where the table does not establish the individual operator, use the publication attribution and record that gap. No independent execution is implied.

A report ID identifies one published comparison. The source, operator, table location and caveats apply to all its rows. The unique observation key is the report ID, extractor name, configuration and column ID. Each column specifies the dataset or split and scoring rule within that comparison. Each row's `values` and optional `sd` follow column order. Convert ratios to percentages and dispersion to percentage points. Keep the full published precision. Use `null` only for unavailable values. Preserve measured zeros. Add a separate report when configurations or evaluation methods change.

Within each source report the first metric sets the initial ranking. Each metric ranks its own finite observations in the declared direction. Ties share a competition rank. Missing cells never rank. Shading interpolates from the worst to the best reported score within each column. Search and display order leave the cohort unchanged. The overview shades ratings and win rates on a fixed 0–100 scale.

## Scope

- Mixed web uses WebforAI's December 2026 reference tables. The WCXB test and WebMainBench loss and miss rates have different thresholds. A missing rate cannot be inferred from an F1 score. The full-page baseline trades clutter for coverage. WebforAI's WCEB comments result uses the current table, not earlier revision commentary.
- Fundus Table 4 uses optional paragraphs, averages article scores and reports dispersion across articles. The editorial exclusions are in Appendix C.
- Scrapinghub uses the latest evaluation section only. The [pinned evaluator](https://github.com/scrapinghub/article-extraction-benchmark/blob/4a3bc979f76c0df73cb95fe272e2fc1b96f9f010/evaluate.py) defines four-word matching and token equality. Readability.js, the Python port and the Go forks stay separate.
- WCXB keeps the dated website transcription and the pinned GitHub table separate. The website includes the hybrid strategy. Per-type scores are from development, never the held-out split. Neither source fills gaps in the other.
- The MinerU v1.1 and WebMainBench difficulty tables retain their distinct DeepSeek labels and Readability measurements. The structured-content subset has its own text and tree metrics. A high table score does not establish correctness of individual figures.

After editing data, update the snapshot date, check affected source fixtures and run `npm run format` and `npm run build`. Review deep links, filtering, metric sorting, the JSON export and the static tables with JavaScript disabled.
