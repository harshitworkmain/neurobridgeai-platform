# Movement, second round: which named move is being done? Plan

26 December 2026. Written before any model was trained on this data.

## Why a second round

The first movement tournament (DREAM) could only tell three therapy activities apart and reached a macro accuracy of 69% on new children. Pranay set a target of 90%, with 80% as the minimum, and asked for other public data. MMASD has named body moves, which is what the Copy Cat game needs: if a model can name the move a child makes, it can check whether the child made the move that was shown.

## Question

Which of 11 named moves is being done in a clip?

## Data

MMASD (Li and others, 2023; shared by its authors on Google Drive): 1,693 clips of 32 autistic children aged 5 to 12 (27 boys, 5 girls) in play therapy, as 3D body points (24 points per person) made from video by the authors. The videos themselves are not shared.

Three things about this data shape the plan:

1. **Three groups of children did three different sets of moves.** 11 children did the robot moves (arm swing, body swing, chest expansion, squat, and drumming), 11 did the rhythm moves (drumming, maracas forward shaking, maracas shaking, sing and clap), and 10 did the yoga poses (frog, tree, twist). A model can score well just by telling the rooms and groups apart. So every score is also given **within the group**: the model may only choose among the moves that the clip's own group did. That is also what the app needs, because the app knows which game is on.
2. **Each clip holds the child and one or more therapists, and the files do not say who is who.** People are followed through the clip by position. Every person followed for at least 40% of the clip is scored (at most four), and the clip's answer is the average.
3. **Published scores on this data split clips at random,** so the same children are in training and test. Here children are never shared between training and test. One check repeats the random split on purpose, to show how much it inflates the score.

   > *Note, 27 December 2026: only some published scores do. Others keep sessions apart.*

## Split

- Development: 24 children. Locked test: 8 children (3 robot, 3 rhythm, 2 yoga), drawn at random. Scored once.

## Models, simplest first

Logistic regression, random forest and gradient boosting on 226 movement measures per person; then four networks on the sequence of 64 poses: a GRU network, a temporal CNN, a graph network that follows the skeleton, and a small transformer. Floor: clip length and number of people only.

## Scoring

- Main score: macro accuracy over the 11 moves (the average of the share of each move that is named correctly), and the same within the group.
- Also accuracy, macro F1, AUROC (each move against the rest), log loss, confusion matrix, score for each move.
- Development: 5-fold cross-validation split by child, 3 repeats. Intervals resample children.
- Winner: the simplest model whose gap to the best macro accuracy has a 95% interval that includes 0.
- Checks: each group alone, the clip marks (y, n, i) in the file names, only the longest-seen person, the random split, and shuffled answers within each child (9 runs).

## Declared in advance

- The licence of the data is not stated on the download page; the paper is CC BY-NC-SA. Treat it as research only until the authors confirm.
- The meaning of the letters y, n and i at the end of the clip names is not documented.
- Nobody marked whether the child did the move well. Naming the move is a first step towards a copy check, not the check itself.
- Body points come from video with the authors' tool (ROMP); the app would need its own body-tracking step and a new test.
