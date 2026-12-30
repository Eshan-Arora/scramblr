# UFR corner practice

Enable **Settings → Experimental → 3-Style trainer**. This preference is off
by default. Turning it off hides the trainer and preserves the deck.

## Practice

Each direction has its own preference and rating. New users start with DG,
DP, DS and their inverses. Open **Selected** (S) and expand a milestone to choose individual drills,
or check its heading to include the whole milestone. Each drill groups
related cases and lists the actual directions using the current letter scheme.
Individual drills and whole milestones can be mixed.

Open **All algs** to browse all 378 directions, regardless of the practice
selection. Rows give the first letter and columns give the second. Tap a
cell or use the arrow keys to see its full algorithm. The sheet uses your
saved choices and fills the remaining cells with recommendations.
Press A to open the sheet before revealing a card. When the grading
buttons appear, A means **Again**.

**Practice selected** saves the selection for this account and syncs it
across devices. Until the first confirmation, each device keeps its old
local selection. Changes from other devices take effect the next time you
open 3-Style after syncing. If devices make different choices offline, the
last change received by the server wins. Signing in brings over a guest
selection only if the account has no saved selection.

The count beside **Selected** shows how many directions were last rated
Good out of all directions in the selected drills and milestones.
Practice stays within the selection. Due reviews take priority, then new
cases appear in lesson order. Changing an algorithm can split
a drill across milestones. Only directions in the selected milestone and
drill are included. A green count means every direction in that drill or
milestone was last rated Good. The Selected button turns green when
the whole selection is complete. Completing
a lesson keeps it available for review until the selection changes.

3-Style and Letter Pairs shuffle due reviews, giving more overdue cards
better odds of appearing early. Once caught up, each extra pass favors
shorter intervals near the front and covers the selection before repeating.
Newly due reviews can interrupt a pass. Again resets the interval and
prioritizes a retry after 50–70 seconds, sooner if no other card is available.

Good schedules a new or missed card for 10 minutes. Further scheduled
successes advance to 1, 3, 7, 14, 30 and 60 days. Extra practice leaves the
schedule alone until the last quarter of the interval. A Good then advances
one level with a shorter delay. For example, recalling a 7-day card after
6 days earns 12 days instead of 14.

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
