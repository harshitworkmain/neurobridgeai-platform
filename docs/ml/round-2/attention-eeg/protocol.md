# Attention from EEG (second round, paper only): plan

Written 26 December 2026, before any model was trained on this data. Only the recording lengths and counts were looked at.

## Why this head changed

Round one used game behaviour of 167 children and reached 54% macro accuracy on a new study. No larger public set of game behaviour with ADHD labels exists. The only larger-signal public data for ADHD is EEG. The app cannot record EEG, so this head is for the paper only.

## Question

Can a short EEG recording tell a child with ADHD from a child without?

## Data

Nasrabadi and others, "EEG data for ADHD / Control children", IEEE DataPort 2020 (DOI 10.21227/rzfh-zn36), as the single-file copy on Kaggle (danizo/eeg-dataset-for-adhd). 121 children aged 7 to 12: 61 with ADHD diagnosed by a psychiatrist (DSM-IV), 60 without. 19 channels at 128 Hz, recorded while the child counted characters in pictures. Recordings last 62 to 338 seconds; children with ADHD took longer on average (155 against 125 seconds).

## Preparing

Filter to 1 to 45 Hz, re-reference to the average of all channels, cut into 4-second windows overlapping by half, drop windows with jumps over 5 times the child's typical size. Per child: power in five frequency bands per channel (level, share, spread across windows), theta to beta ratio per channel, and how the channels move together (log of the covariance matrix).

## Split

By child, always. 30 children are locked away (stratified, fixed seed) and scored once at the end. The other 91 are for development: 5-fold cross-validation, 3 repeats. No window of a test child is ever used in training.

## Models

1. Logistic regression on band power
2. Support vector machine on band power
3. Random forest on band power
4. Gradient boosting on band power
5. Logistic regression on channel links
6. EEGNet, a compact CNN on the raw windows (a child's answer is the average over the child's windows)
7. CNN with GRU on the raw windows

Floor: recording length only. If the floor scores well, the task length leaks the label and every score must be read against it.

## Scoring

Main score: macro accuracy (average of the share of ADHD children found and the share of other children cleared), cut-off chosen on children not being scored. Also AUROC, macro F1, log loss, confusion matrix, calibration, "not sure" trade-off. 95% intervals by bootstrap over children.

Winner: the simplest model whose gap to the highest development score has a 95% interval that includes 0. Shuffled-label test on the winner (19 runs).

## Known limits before starting

- 121 children from one clinic and one device. A locked test of 30 children gives intervals of about 15 points either way.
- Published work on this data often reports 95% and more by splitting windows at random, so the same child is in training and test. Those figures cannot be compared with a split by child.

  > *Note, 27 December 2026: this is not true of every paper. At least two published studies keep children apart, with 82% and 93% (99% with data augmentation).*

- There is no second EEG study to test on, so nothing here shows the result holds elsewhere.
