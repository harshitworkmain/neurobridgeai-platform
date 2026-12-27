# Story: word counts joined with the part files (round 5, 27 December 2026)

`story-words.json` adds a second model to the seven part files in `..` and says how to join the two. The part files stay in use.

For each part, "clearly there" is decided like this (the `how` list in the file has the exact steps):

1. `chance_measures`: the chance from the part's existing file that the part is clearly there (the sum of the chances of the scores from `clearly_there_from_score` up).
2. `chance_words`: the same chance from the word-counts model in this file: the story is split into words and pairs of neighbouring words, weighted (`words.idf`), and put through the part's `coef` and `intercept`.
3. `joined = measures x logit(chance_measures) + words x logit(chance_words) + constant`; clearly there when `joined >= cut`.

Each part has six `examples` with both chances, the joined value and the answer; the stories are the ones in the examples of the part files, in the same order.

| | Part files alone | Joined |
|---|---|---|
| Cross-validation (330 stories) | 74.7% (72 to 77) | 76.5% (74 to 79) |
| 83 locked stories (third use) | 73.7% (69 to 78) | 75.8% (71 to 80) |

Macro accuracy of "clearly there", averaged over the seven parts. The gain on the locked stories is 2.1 points (-1.9 to +6.0), so it cannot be told from no gain there; in cross-validation it is 1.7 points (0.1 to 3.5). The final scores 0 to 3 still come from the part files. Full account: `../../../round-5/report.md`.
