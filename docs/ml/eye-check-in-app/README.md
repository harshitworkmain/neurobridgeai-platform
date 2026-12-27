# Eye tracking in the app, checked against the training pipeline

27 December 2026. Version 4 of the app (eye tracking built in), production build, run in the cloud with real faces.

## What was checked

The app turns each camera picture into two eye pictures and ten head numbers in the browser, runs the eye model there, and applies its own calibration. The model was trained in Python. If the two paths differed, the app's answers would be worse than the report says, without anyone noticing.

4,011 pictures of the 11 locked WebGazer people (the new people of the round-3 test) were shown to the app's own camera code, and its numbers were compared with the training pipeline's numbers for the same pictures.

## Result

| What | App against training pipeline |
| --- | --- |
| Pictures with no face found in the app | 0 of 4,011 |
| Ten head numbers | correlation 1.000 for each |
| Eye pictures | 0.01 grey levels apart on average |
| Point on the screen | 0.017 cm apart on average |
| Macro accuracy over 9 zones, with the app's own calibration and look code | 75.9%, the same as the round-3 report |
| Time for one picture (4 cores, no graphics card) | 56 ms, about 18 pictures a second |

Nothing was refused by the page's content security policy and no file was missing.

One thing to know: with the app's rule that 7 of the 8 check dots must be right before eye tracking is used, one of the 11 people (76% right in the looks) would be turned away, while the person the model fails on (12%) passes.

## Files

- `compare.json`: every comparison above, per head number.
- `head_numbers.csv`: the ten head numbers of both paths.
- `drive.log`: the browser run.
- `scratch-code/`: the page and drivers used for the check. They are not part of the repository.

No camera picture is stored here, and no table with the answers of single people.
