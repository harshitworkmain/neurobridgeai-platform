# Models from the platform's own play data

**MADE-UP DATA. These files test the code and must not be used.** 15345 rounds of 500 children, export simulated-1.

| Model | State | Why |
|---|---|---|
| round checker | made | train_rounds: 9935; train_children: 404; auroc_folds: 1.0; test_rounds: 2365; test_children: 96; auroc_test: 1.0; brier_test: 0.0; found_test: 0.996; false_alarms_test: 0.0; needed_auroc_test: 0.7 |
| break predictor | made | train_rounds: 12399; train_children: 404; auroc_folds: 0.69; test_rounds: 2946; test_children: 96; auroc_test: 0.702; brier_test: 0.094; found_test: 0.305; false_alarms_test: 0.087; needed_auroc_test: 0.65 |
| level chooser: bubbles | held back | train_rounds: 2212; train_children: 381; test_rounds: 567; test_children: 93; right_with_rule: 0.569; right_with_model: 0.663; rounds_that_tell_them_apart: 7; needed_rounds_that_tell_them_apart: 30; gain_low: 0.008; gain_high: 0.161 |
| level chooser: memory | held back | train_rounds: 2169; train_children: 386; test_rounds: 526; test_children: 87; right_with_rule: 0.581; right_with_model: 0.63; rounds_that_tell_them_apart: 2; needed_rounds_that_tell_them_apart: 30; gain_low: -0.002; gain_high: 0.104 |
| level chooser: stars | held back | train_rounds: 2241; train_children: 383; test_rounds: 499; test_children: 90; right_with_rule: 0.526; right_with_model: 0.494; rounds_that_tell_them_apart: 7; needed_rounds_that_tell_them_apart: 30; gain_low: -0.154; gain_high: 0.087 |
| personal progress: bubbles, always_five | made | icc: 0.0; steady_enough_to_follow_one_child: False |
| personal progress: bubbles, answer_ms | made | icc: 0.484; steady_enough_to_follow_one_child: False |
| personal progress: bubbles, right_share | made | icc: 0.79; steady_enough_to_follow_one_child: True |
| personal progress: bubbles, sometimes | made | icc: -0.065; steady_enough_to_follow_one_child: False |
| personal progress: memory, always_five | made | icc: 0.0; steady_enough_to_follow_one_child: False |
| personal progress: memory, answer_ms | made | icc: 0.631; steady_enough_to_follow_one_child: False |
| personal progress: memory, right_share | made | icc: 0.797; steady_enough_to_follow_one_child: True |
| personal progress: memory, sometimes | made | icc: -0.143; steady_enough_to_follow_one_child: False |
| personal progress: stars, always_five | made | icc: 0.0; steady_enough_to_follow_one_child: False |
| personal progress: stars, answer_ms | made | icc: 0.594; steady_enough_to_follow_one_child: False |
| personal progress: stars, right_share | made | icc: 0.776; steady_enough_to_follow_one_child: True |
| personal progress: stars, sometimes | made | icc: 0.031; steady_enough_to_follow_one_child: False |
| play by age: bubbles, always_five | held back | every child has the same value |
| play by age: bubbles, answer_ms | made | inside_10_to_90_test: 0.803; under_10_test: 0.098; over_90_test: 0.098; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: bubbles, right_share | made | inside_10_to_90_test: 0.852; under_10_test: 0.098; over_90_test: 0.049; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: bubbles, sometimes | made | inside_10_to_90_test: 0.786; under_10_test: 0.071; over_90_test: 0.143; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.0 |
| play by age: memory, always_five | held back | every child has the same value |
| play by age: memory, answer_ms | made | inside_10_to_90_test: 0.721; under_10_test: 0.191; over_90_test: 0.088; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: memory, right_share | made | inside_10_to_90_test: 0.853; under_10_test: 0.088; over_90_test: 0.059; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: memory, sometimes | made | inside_10_to_90_test: 0.889; under_10_test: 0.044; over_90_test: 0.067; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.0 |
| play by age: stars, always_five | held back | every child has the same value |
| play by age: stars, answer_ms | made | inside_10_to_90_test: 0.869; under_10_test: 0.049; over_90_test: 0.082; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: stars, right_share | made | inside_10_to_90_test: 0.869; under_10_test: 0.098; over_90_test: 0.033; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.03 |
| play by age: stars, sometimes | made | inside_10_to_90_test: 0.875; under_10_test: 0.025; over_90_test: 0.1; needed: [0.7, 0.9]; most_on_one_side: 0.2; least_on_one_side: 0.0 |
| play-style map: bubbles | made | kept: 1.0 |
| play-style map: memory | made | kept: 1.0 |
| play-style map: stars | made | kept: 1.0 |

"waiting": the hand-written rules stay in use. "held back": enough data, but not good enough on the test families, so not used either.
