# UFR corner practice

Enable **Settings → Experimental → 3-Style trainer**. This preference is off
by default. Turning it off hides the trainer and preserves the deck.

## Practice

Each direction has its own preference and rating. New users start with DG,
DP, DS and their inverses. Expand a milestone to choose individual drills,
or check its heading to include the whole milestone. Each drill groups
related cases and lists the actual directions using the current letter scheme.
Individual drills and whole milestones can be mixed. The selection is saved
on this device per account, including existing whole-milestone selections.

Practice stays within the selection, prioritizing due reviews, then new
cases in lesson order. When the queue is ahead of schedule it repeats the
nearest reviews from the same selection. Changing an algorithm can split
a drill across milestones. Only directions in the selected milestone and
drill are included. A green count means every direction in that drill or
milestone was last rated Good. The Milestones button turns green when
the whole selection is complete. Completing
a lesson keeps it available for review until the selection changes.

The 36 directions containing Speffz B have their own UBR lesson. N and Q
are separate stickers on that piece. The other lessons cover eight-movers,
one-turn setups, familiar setups, remaining setups and advanced cases.
The plan draws on [Jack Cai's practice advice](https://www.youtube.com/watch?v=ZIpdlRtLPyw&t=106s)
and the [UFR target order](https://docs.google.com/document/d/10-9vkqjsufa8oCO8pdmFVYY4jOe02ty-afKKXPxlyQc/edit?tab=t.0).
Related three-turn setups stay together where possible. For example, DW,
AW and HW share the same setup. Hints strip as few moves as possible to
reach another algorithm in the personal deck. The default PI is D into TI.
A hint describes a match in the deck, independently of review progress.

A saved choice takes precedence over the inverse of the opposite choice,
which takes precedence over the starting suggestion. Changes recalculate
dependent cases. When the current direction changes milestones, Later
replaces both grades. Space or the right arrow continues without submitting
a rating. Preferences are saved immediately. Choosing an algorithm that moves a
graded direction resets that direction's rating and due date. The inverse
and any dependent cases retain their ratings, even when they also move.

## Local catalog

The December 2026 snapshot in `src/lib/ufr.json` holds 2,392 options keyed
by physical Speffz direction. Each row holds an algorithm, move count and
source label. Source links are optional and practice requires no live lookup.

- [BLDDB manmade](https://v2.blddb.net/corner?mode=manmade&position=UFR-UBL-%2A)
  covers all directions. The first recommendation prioritizes direct R/U/D
  comms and one-turn setups, then BLDDB order. RUD marks six extra setups.
- [J Perm](https://docs.google.com/spreadsheets/d/1rCpr-RVZVHq4S3ctRvuCfl37uy8A27okymzt5yqMPvk/edit#gid=1765538640)
  covers 370 directions. UW was blank and AI, GH, KW, NT, SI, TN and WL
  failed cycle verification.
- [Jack Cai's personal list](https://docs.google.com/spreadsheets/d/17cEtotfUXYQeCMpEp1H9qhVmbACsO3tmzKOM2zj-9PQ/edit#gid=1730709962)
  supplied 177 verified families. His [starter list](https://docs.google.com/spreadsheets/d/1b-4JhfmL89ZMT4wkoazoFNHJ0GidKrUm8NC0OzNcRdk/edit#gid=0)
  supplied the other 12. An unlisted direction uses the inverse. A label
  means the list contains the comm or its inverse. Matching notation shares
  one row. The Jack Cai link opens the applicable list.

Move counts use the listed BLDDB execution or the expanded comm with adjacent
same-face turns combined. Rotations are free and a half turn counts once.
Plain executions without a decomposition use move count for placement.
The test suite simulates each option and its inverse to check the intended
corner cycle, orientations and absence of side effects.
