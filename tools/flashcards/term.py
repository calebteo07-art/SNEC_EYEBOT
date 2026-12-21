#!/usr/bin/env python3
"""A simulated term of study: what a scheduler does to one student, measured
before any student meets it.

One student works through the whole OA bank: a new ladder deck every study day
until the bank runs out, plus every card that is due. Whether a card is
remembered is drawn from the forgetting curve of a true memory kept beside the
scheduler's own bookkeeping, so a scheduler that waits too long pays in misses
and one that asks too soon pays in reviews. First sight of a card is right 3
times in 4.

The true memory is itself a model, and there are two readings of a miss:

    "model"   FSRS as published: every miss makes the card truly harder.
    "frozen"  A miss is chance. The first answer sets the card's difficulty
              and it never moves.

Real students sit somewhere between, so a result that holds under both is
worth trusting, and one that flips is an open question. Nothing here knows
anything about a real student: no database, no network, no key.

What the two truths cannot show, so that no number here is read for more than
it is:

  - Under "model" the truth is FSRS itself, with the same parameters, days and
    answers. FSRS then plans exactly as the oracle does. That row is the
    plumbing checked, not FSRS measured, and SM-2 is being marked against
    FSRS's own curve.
  - "frozen" has two difficulties, 2.1 and 6.4, dealt by the first answer,
    which is a coin that lands right 3 times in 4 for every card. It bounds
    "misses are chance". It is not a model of cards that are hard in themselves.
  - FSRS, the oracle and the app's SM-2 all stop at COURSE_INTERVAL_CAP. The
    SM-2 row with no cap is the default as it was until 2026-12-21: it
    separates what the cap does from what the algorithm does.
  - Every study day is 09:00 sharp and only due cards are reviewed. The app
    counts due dates by calendar day and schedules whatever a deck held.

Left alone, the student answers every due card the day it is due. The app serves
ten a round. With `budget` the student answers that many reviews a day and no
more, taken from the head of what the review mix would serve (`waiting`), and
the rest wait. `--rounds` prints that table for the default scheduler. What it
cannot show: the day's new deck is still played in full on top of the budget,
and a review round short of ten cards is not topped up with new ones.

The app deals a new deck every day whatever is waiting. With `hold_over` the
day's new deck stays in the box while more than that many cards still wait
after the day's reviews, and it is the next deck dealt. A student held back
meets fewer cards, so read "known" beside `known_of_bank`, where a card never
met counts as not known. A held day is also a shorter day, unless `held_round`
gives the deck's time to more reviews. `--rounds` with `--hold` prints that
table.

Usage:
    python -m tools.flashcards.term [--days 180] [--seeds 1,2,3] [--skip 0.3]
    python -m tools.flashcards.term --rounds 1,2,3     # review rounds a day
    python -m tools.flashcards.term --rounds 1,2,3 --hold 0,20,40   # pacing

Usage (from other tools):
    from tools.flashcards.term import simulate, fsrs_step, sm2_step, ORACLE
"""

import argparse
import random
import sys
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from statistics import mean, pstdev
from datetime import datetime, timedelta, timezone

from tools.flashcards import fsrs, sm2
from tools.flashcards.card_levels import DECK_COUNT, get_deck_cards
from tools.flashcards.flashcard_sets import topic_sets_for
from tools.flashcards.forecast import review_order
from tools.flashcards.fsrs import AGAIN, EASY, GOOD

HARD_FROM = 9.0  # difficulty runs 1 to 10; from here a right answer earns little
FIRST_SIGHT_RIGHT = 0.75
ORACLE = "oracle"  # in place of a step: plan every card from its true memory
ROUND = 10         # cards in one round of the review mix
ORDERS = ("weakest", "oldest", "strongest")  # see `waiting`; the first is the app's

_START = datetime(2026, 12, 21, 9, 0, tzinfo=timezone.utc)
_NEW_CARD = {"repetitions": 0, "easiness": 2.5, "interval_days": 0, "last_reviewed": None}


@dataclass(frozen=True)
class Term:
    cards: int                 # cards met
    study_days: int
    reviews: int               # due cards answered (first sights are not reviews)
    due_per_day: tuple[int, ...]  # cards waiting when the day's study starts
    longest_interval: int
    known_at_the_end: float    # mean true chance of recall the day after the term
    under_target: tuple[int, ...]  # per day, after that day's study: cards at 90% or under
    difficulties: tuple[float, ...]  # the scheduler's difficulty for every card, at the end
    true_difficulties: tuple[float, ...]  # the true memory's, card for card with the line above
    told_easy: int             # times the scheduler was told Easy
    recall_at_review: tuple[tuple[float, float], ...]  # (scheduler's difficulty, true recall) per review
    answered_per_day: tuple[int, ...] = ()  # of those waiting, the ones answered that day
    bank: int = 0              # cards there were to meet
    decks_dealt: int = 0
    held_days: int = 0         # study days whose new deck stayed in the box

    @property
    def hard_cards(self) -> int:
        return sum(d >= HARD_FROM for d in self.difficulties)

    @property
    def known_of_bank(self) -> float:
        """`known_at_the_end` over the whole bank: a card never met is not known."""
        return self.known_at_the_end * self.cards / self.bank if self.bank else 0.0


def fsrs_step(row: dict, rating: int, now: datetime) -> dict:
    """One deck-completion review under FLASHCARD_SCHEDULER=fsrs, migration 020 applied."""
    got = fsrs.schedule(row, rating, now)
    return {"interval_days": got.interval, "easiness": got.easiness,
            "repetitions": got.repetitions, "stability": got.stability,
            "difficulty": got.difficulty, "last_reviewed": now.isoformat()}


def sm2_step(row: dict, rating: int, now: datetime) -> dict:
    """SM-2 with no cap, as deck completion planned until the cap went in. The app
    has no such mode now: it is here so the cap's effect can be told from the
    algorithm's. Right is quality 5, a miss is 2."""
    interval, easiness, reps = sm2.next_review(
        2 if rating == AGAIN else 5, row["repetitions"], row["easiness"], row["interval_days"])
    return {"interval_days": interval, "easiness": easiness, "repetitions": reps}


def sm2_capped_step(row: dict, rating: int, now: datetime) -> dict:
    """One deck-completion review under the default: the app's own step,
    `sm2.course_review`, SM-2 held to the course cap FSRS plans under."""
    interval, easiness, reps = sm2.course_review(
        2 if rating == AGAIN else 5, row["repetitions"], row["easiness"], row["interval_days"])
    return {"interval_days": interval, "easiness": easiness, "repetitions": reps}


def oa_decks() -> list[list[str]]:
    """The OA ladder, deck by deck, as question stems."""
    return [[card["stem"] for card in get_deck_cards("OA", s["topic_key"], level)]
            for s in topic_sets_for("OA") for level in range(1, DECK_COUNT + 1)]


def waiting(rows: Mapping[str, Mapping], now: datetime, order: str = "weakest") -> list[str]:
    """The cards the review mix holds for a student at `now`, in the order asked.

    Which cards is always the app's answer, `forecast.review_order`: slipped or
    due by date. The orders differ only in who goes first:

        "weakest"    the app's own: slipped cards by how little is left of them,
                     then the rest by due date.
        "oldest"     by the date a card fell due, then by the order it was met.
        "strongest"  by how much the scheduler thinks is left, most first.

    Args:
        rows: Stem -> the card's `flashcards` row, in the order the cards were met.
    """
    if order not in ORDERS:
        raise ValueError(f"order must be one of {ORDERS}, got {order!r}")
    served = review_order(rows.values(), now, now.date())
    if order == "weakest":
        return served
    held = set(served)
    if order == "oldest":
        return sorted((stem for stem in rows if stem in held), key=lambda s: rows[s]["next_due"])
    return sorted(served, key=lambda s: (-fsrs.retrievability(
        fsrs.days_since(rows[s]["last_reviewed"], now), fsrs.memory_of(rows[s]).stability), s))


def simulate(
    step: Callable[[dict, int, datetime], dict] | str,
    *,
    days: int = 180,
    seed: int = 11,
    decks: Sequence[Sequence[str]] | None = None,
    truth: str = "model",
    skip: float = 0.0,
    rating_of: Callable[[bool, float, random.Random], int] | None = None,
    budget: int | None = None,
    order: str = "weakest",
    hold_over: int | None = None,
    held_round: int = 0,
) -> Term:
    """One student's term under `step`.

    Args:
        step:      (row, rating, now) -> the row's new schedule columns, or ORACLE.
        decks:     Stems, one list per study day. Defaults to the OA ladder.
        truth:     "model" or "frozen" (see the module docstring).
        skip:      The chance that any one day is not studied at all.
        rating_of: (correct, true recall, rng) -> the rating the scheduler is
                   told. Defaults to Good for right and Again for a miss, which
                   is all deck completion knows. The true memory always gets
                   that default, whatever the scheduler hears. The oracle
                   reads the truth and is told nothing.
        budget:    The most reviews answered in a day, from the head of
                   `waiting`. None answers every card due by date, in the
                   order the cards were met, as this tool always has.
        order:     With a budget, who goes first (see `waiting`).
        hold_over: Hold the day's new deck while more than this many cards
                   still wait after the day's reviews. None deals a deck
                   every study day, as the app does.
        held_round: On a day the deck is held, this many more reviews are
                   answered in its place.
    """
    if hold_over is not None and hold_over < 0:
        raise ValueError(f"hold_over must be 0 or more, got {hold_over!r}")
    if held_round < 0 or (held_round and hold_over is None):
        raise ValueError(f"held_round needs a hold_over and must be 0 or more, got {held_round!r}")
    if budget is not None and budget < 0:
        raise ValueError(f"budget must be 0 or more, got {budget!r}")
    if order not in ORDERS:
        raise ValueError(f"order must be one of {ORDERS}, got {order!r}")
    if truth not in ("model", "frozen"):
        raise ValueError(f"truth must be 'model' or 'frozen', got {truth!r}")
    decks = oa_decks() if decks is None else decks
    # Three dice, so skipping days or rating answers never changes which answers are right.
    rng = random.Random(seed)
    skip_rng, rating_rng = random.Random(f"{seed}-skip"), random.Random(f"{seed}-rating")

    rows: dict[str, dict] = {}
    memory: dict[str, fsrs.MemoryState] = {}
    last: dict[str, int] = {}
    due_on: dict[str, int] = {}
    due_per_day, answered_per_day, under_target, at_review = [], [], [], []
    study_days = dealt = held_days = told_easy = 0

    def held(stem: str) -> float:
        """The difficulty the scheduler holds for a card it has reviewed."""
        return memory[stem].difficulty if step == ORACLE else fsrs.memory_of(rows[stem]).difficulty

    for day in range(days):
        if skip_rng.random() < skip:
            due_per_day.append(0)
            answered_per_day.append(0)
        else:
            now = _START + timedelta(days=day)
            if budget is None:
                due = [stem for stem, on in due_on.items() if on <= day]
                due_per_day.append(len(due))
            else:
                pile = waiting(rows, now, order)
                due_per_day.append(len(pile))
                due = pile[:budget]
            study_days += 1
            fresh = []
            if dealt < len(decks):
                if hold_over is not None and due_per_day[-1] - len(due) > hold_over:
                    held_days += 1
                    due = pile[:budget + held_round]
                else:
                    fresh = [stem for stem in dict.fromkeys(decks[dealt]) if stem not in rows]
                    dealt += 1
            answered_per_day.append(len(due))
            for stem in due + fresh:
                if stem in rows:
                    recall = fsrs.retrievability(day - last[stem], memory[stem].stability)
                    at_review.append((held(stem), recall))
                else:
                    recall = FIRST_SIGHT_RIGHT
                correct = rng.random() < recall
                answer = GOOD if correct else AGAIN
                before = memory.get(stem)
                after = fsrs.review(before, answer, day - last.get(stem, day))
                if truth == "frozen" and before is not None:
                    after = fsrs.MemoryState(after.stability, before.difficulty)
                memory[stem], last[stem] = after, day
                if step == ORACLE:
                    rows[stem] = {"interval_days": min(fsrs.interval_for(after.stability),
                                                       fsrs.COURSE_INTERVAL_CAP)}
                else:
                    told = answer if rating_of is None else rating_of(correct, recall, rating_rng)
                    told_easy += told == EASY
                    rows[stem] = step(rows.get(stem, _NEW_CARD), told, now)
                due_on[stem] = day + rows[stem]["interval_days"]
                # The columns a `flashcards` row has beside its schedule, so the
                # app's own readers (`waiting`) can be put to the same row.
                rows[stem] = {**rows[stem], "card_id": stem, "last_reviewed": now.isoformat(),
                              "next_due": (now + timedelta(days=rows[stem]["interval_days"])).date().isoformat()}
        under_target.append(sum(
            fsrs.retrievability(day - last[s], memory[s].stability) <= fsrs.DESIRED_RETENTION
            for s in rows))

    return Term(
        cards=len(rows),
        study_days=study_days,
        reviews=sum(answered_per_day),
        due_per_day=tuple(due_per_day),
        longest_interval=max((r["interval_days"] for r in rows.values()), default=0),
        known_at_the_end=(sum(fsrs.retrievability(days - last[s], memory[s].stability) for s in rows)
                          / len(rows)) if rows else 0.0,
        under_target=tuple(under_target),
        difficulties=tuple(held(s) for s in rows),
        true_difficulties=tuple(memory[s].difficulty for s in rows),
        told_easy=told_easy,
        recall_at_review=tuple(at_review),
        answered_per_day=tuple(answered_per_day),
        bank=len({stem for deck in decks for stem in deck}),
        decks_dealt=dealt,
        held_days=held_days,
    )


# ── The report ──────────────────────────────────────────────────────────────

def easy_at_random(share: float) -> Callable[[bool, float, random.Random], int]:
    """A grade that says Easy on `share` of right answers and knows nothing."""
    return lambda correct, recall, rng: AGAIN if not correct else EASY if rng.random() < share else GOOD


def easy_when_strong(recall_from: float) -> Callable[[bool, float, random.Random], int]:
    """A grade that says Easy exactly when the true memory was at `recall_from` or over."""
    return lambda correct, recall, rng: AGAIN if not correct else EASY if recall >= recall_from else GOOD


# (name, step, rating_of, whether the step keeps a difficulty of its own). SM-2
# keeps none: read through `fsrs.memory_of` its rows give a number that mostly
# follows the interval (a card the day after a miss reads 8), so the report
# leaves SM-2's difficulty columns empty.
SCHEDULERS = (
    ("SM-2, no cap (as it was)", sm2_step, None, False),
    ("SM-2, 60-day cap (the default)", sm2_capped_step, None, False),
    ("FSRS, Again and Good", fsrs_step, None, True),
    ("FSRS, Easy on 30% at random", fsrs_step, easy_at_random(0.3), True),
    ("FSRS, Easy when recall is 95%+", fsrs_step, easy_when_strong(0.95), True),
    ("Oracle (plans from the truth)", ORACLE, None, True),
)

LEGEND = """\
reviews   due cards answered over the term, mean over the seeds, then the spread (sd).
peak      the most cards due on one day (new cards not counted).
known     mean true chance of recall, over every card met, the day after the term.
under 90% cards a day's study left at 90% recall or under: the mean day, then the worst.
hard      cards the scheduler holds at difficulty 9 or more at the end.
@review   true recall at the moment a due card is asked. A card missed comes back
          the next day at well under 90%, so 89% here is on target.
@hard     the same, for reviews of cards held at 9 or more.
share     the part of all reviews that those cards take.
Easy      times the scheduler was told Easy.
A dash    nothing to measure: SM-2 keeps no difficulty, or no review qualified.
Every row but the first stops at 60 days. Under truth "model" FSRS is the oracle by
construction, and SM-2 is marked against FSRS's own curve. Under "frozen" a card's
difficulty is one of two values, set by its first answer."""


def summarise(terms: Sequence[Term], keeps_difficulty: bool = True) -> dict:
    """The report's numbers for one scheduler over several seeds. None where
    there is nothing to measure."""
    reviews = [t.reviews for t in terms]
    asked = [recall for t in terms for _, recall in t.recall_at_review]
    hard = [recall for t in terms for d, recall in t.recall_at_review if d >= HARD_FROM]
    days = [count for t in terms for count in t.under_target]
    met = any(t.cards for t in terms)
    return {
        "reviews": mean(reviews),
        "spread": pstdev(reviews),
        "peak": mean(max(t.due_per_day, default=0) for t in terms),
        "known": mean(t.known_at_the_end for t in terms) if met else None,
        "under_mean": mean(days) if days else None,
        "under_worst": max(days, default=None),
        "hard": mean(t.hard_cards for t in terms) if keeps_difficulty and met else None,
        "at_review": mean(asked) if asked else None,
        "at_hard": mean(hard) if keeps_difficulty and hard else None,
        "share": len(hard) / len(asked) if keeps_difficulty and asked else None,
        "told_easy": mean(t.told_easy for t in terms),
    }


def _cell(value, spec: str, width: int) -> str:
    return f"{'-' if value is None else format(value, spec):>{width}}"


_HEAD = (f"  {'':<32}{'reviews':>8}{'sd':>5}{'peak':>6}{'known':>8}{'under 90%':>13}"
         f"{'hard':>6}{'@review':>9}{'@hard':>8}{'share':>7}{'Easy':>6}")


def _row(name: str, got: dict) -> str:
    return (f"  {name:<32}" + _cell(got["reviews"], ".0f", 8) + _cell(got["spread"], ".0f", 5)
            + _cell(got["peak"], ".0f", 6) + _cell(got["known"], ".1%", 8)
            + _cell(got["under_mean"], ".1f", 7) + _cell(got["under_worst"], "d", 6)
            + _cell(got["hard"], ".0f", 6) + _cell(got["at_review"], ".1%", 9)
            + _cell(got["at_hard"], ".1%", 8) + _cell(got["share"], ".0%", 7)
            + _cell(got["told_easy"], ".0f", 6))


def report(days: int, seeds: Sequence[int], skip: float) -> str:
    out = [f"A term of {days} days on the OA bank, {skip:.0%} of days skipped, "
           f"{len(seeds)} seeds ({', '.join(map(str, seeds))}).", LEGEND]
    for truth in ("model", "frozen"):
        out += [f"\ntruth: {truth}", _HEAD]
        for name, step, rating_of, keeps_difficulty in SCHEDULERS:
            terms = [simulate(step, days=days, seed=seed, truth=truth, skip=skip, rating_of=rating_of)
                     for seed in seeds]
            out.append(_row(name, summarise(terms, keeps_difficulty)))
            if truth == "model" and name == "FSRS, Again and Good":
                plain = terms
    edges = (1, 3, 5, 7, 9, 10.01)
    spread = ", ".join(
        f"{lo:g} to {min(hi, 10):g}: {mean(sum(lo <= d < hi for d in t.difficulties) for t in plain):.0f}"
        for lo, hi in zip(edges, edges[1:]))
    out.append(f"\nFSRS, Again and Good, truth: model. Of {mean(t.cards for t in plain):.0f} cards, "
               f"the scheduler's difficulty at the end, mean over the seeds: {spread}")
    return "\n".join(out)


_ROUND_HEAD = (f"  {'rounds a day':<18}{'reviews':>8}{'sd':>5}{'known':>8}{'@review':>9}"
               f"{'under 90%':>11}{'most':>6}{'left':>6}")

ROUND_LEGEND = f"""\
rounds a day  review rounds of {ROUND} cards, on top of the day's new deck, and who is asked
              first: weakest (the app), oldest due date, or strongest.
reviews       due cards answered over the term, mean over the seeds, then the spread (sd).
known         mean true chance of recall, over every card met, the day after the term.
@review       true recall at the moment a card is asked.
under 90%     cards a day's study left at 90% true recall or under, the mean day.
most          the most cards waiting on one morning.
left          cards still waiting after the last day's study.
The scheduler is the default, SM-2 under the 60-day cap. The last row answers every due
card the day it is due, which is what every other table from this tool assumes."""


def _round_row(name: str, terms: Sequence[Term]) -> str:
    got = summarise(terms, keeps_difficulty=False)
    left = mean(t.due_per_day[-1] - t.answered_per_day[-1] for t in terms)
    return (f"  {name:<18}" + _cell(got["reviews"], ".0f", 8) + _cell(got["spread"], ".0f", 5)
            + _cell(got["known"], ".1%", 8) + _cell(got["at_review"], ".1%", 9)
            + _cell(got["under_mean"], ".1f", 11) + _cell(got["peak"], ".0f", 6)
            + _cell(left, ".0f", 6))


def round_report(days: int, seeds: Sequence[int], skip: float, rounds: Sequence[int]) -> str:
    """The default scheduler when the student plays so many review rounds a day."""
    out = [f"A term of {days} days on the OA bank, {skip:.0%} of days skipped, "
           f"{len(seeds)} seeds ({', '.join(map(str, seeds))}).", ROUND_LEGEND]
    for truth in ("model", "frozen"):
        def run(**budget) -> list[Term]:
            return [simulate(sm2_capped_step, days=days, seed=seed, truth=truth, skip=skip, **budget)
                    for seed in seeds]

        out += [f"\ntruth: {truth}", _ROUND_HEAD]
        out += [_round_row(f"{count} {order}", run(budget=count * ROUND, order=order))
                for count in rounds for order in ORDERS]
        out.append(_round_row("every due card", run()))
    return "\n".join(out)


_PACE_NAME = 34
_PACE_HEAD = (f"  {'rounds a day, the new deck':<{_PACE_NAME}}{'met':>6}{'held':>6}{'answers':>9}"
              f"{'known':>8}{'of bank':>9}{'most':>6}{'left':>6}")

PACE_LEGEND = f"""\
rounds a day  review rounds of {ROUND} cards, weakest first, as the app serves them.
the new deck  "a deck every day" is the app. "held over N": the day's new deck stays in
              the box while more than N cards still wait after the day's reviews. "a round
              instead": on a held day one more review round is played in the deck's place.
met           cards met by the end of the term.
held          study days whose new deck was held.
answers       every card answered over the term, reviews and first sights.
known         mean true chance of recall, over the cards met, the day after the term.
of bank       the same over the whole bank: a card never met counts as not known.
most          the most cards waiting on one morning.
left          cards still waiting after the last day's study.
The scheduler is the default, SM-2 under the 60-day cap."""


def _pace_row(name: str, terms: Sequence[Term]) -> str:
    met = any(t.cards for t in terms)
    played = [t for t in terms if t.due_per_day]
    return (f"  {name:<{_PACE_NAME}}" + _cell(mean(t.cards for t in terms), ".0f", 6)
            + _cell(mean(t.held_days for t in terms), ".0f", 6)
            + _cell(mean(t.reviews + t.cards for t in terms), ".0f", 9)
            + _cell(mean(t.known_at_the_end for t in terms) if met else None, ".1%", 8)
            + _cell(mean(t.known_of_bank for t in terms) if met else None, ".1%", 9)
            + _cell(mean(max(t.due_per_day) for t in played) if played else None, ".0f", 6)
            + _cell(mean(t.due_per_day[-1] - t.answered_per_day[-1] for t in played) if played else None,
                    ".0f", 6))


def pacing_report(days: int, seeds: Sequence[int], skip: float, rounds: Sequence[int],
                  lines: Sequence[int]) -> str:
    """The default scheduler when the new deck waits for the pile to come down."""
    out = [f"A term of {days} days on the OA bank, {skip:.0%} of days skipped, "
           f"{len(seeds)} seeds ({', '.join(map(str, seeds))}).", PACE_LEGEND]
    for truth in ("model", "frozen"):
        def run(count: int, **rule) -> list[Term]:
            return [simulate(sm2_capped_step, days=days, seed=seed, truth=truth, skip=skip,
                             budget=count * ROUND, **rule) for seed in seeds]

        out += [f"\ntruth: {truth}", _PACE_HEAD]
        for count in rounds:
            out.append(_pace_row(f"{count}, a deck every day", run(count)))
            for line in lines:
                out.append(_pace_row(f"{count}, held over {line}", run(count, hold_over=line)))
                out.append(_pace_row(f"{count}, held over {line}, a round instead",
                                     run(count, hold_over=line, held_round=ROUND)))
    return "\n".join(out)


def _days(text: str) -> int:
    if (days := int(text)) < 1:
        raise argparse.ArgumentTypeError("a term is at least one day")
    return days


def _chance(text: str) -> float:
    if not 0.0 <= (chance := float(text)) <= 1.0:
        raise argparse.ArgumentTypeError("a chance is between 0 and 1")
    return chance


def _seeds(text: str) -> list[int]:
    try:
        seeds = [int(part) for part in text.split(",")]
    except ValueError:
        raise argparse.ArgumentTypeError("seeds are whole numbers with commas between") from None
    return seeds


def _rounds(text: str) -> list[int]:
    try:
        rounds = [int(part) for part in text.split(",")]
    except ValueError:
        raise argparse.ArgumentTypeError("rounds are whole numbers with commas between") from None
    if min(rounds) < 1:
        raise argparse.ArgumentTypeError("a day has at least one round")
    return rounds


def _lines(text: str) -> list[int]:
    try:
        lines = [int(part) for part in text.split(",")]
    except ValueError:
        raise argparse.ArgumentTypeError("lines are whole numbers with commas between") from None
    if min(lines) < 0:
        raise argparse.ArgumentTypeError("a line is 0 cards or more")
    return lines


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--days", type=_days, default=180)
    parser.add_argument("--seeds", type=_seeds, default=list(range(1, 13)), help="comma-separated")
    parser.add_argument("--skip", type=_chance, default=0.0, help="chance a day is not studied")
    parser.add_argument("--rounds", type=_rounds, metavar="1,2,3",
                        help="print the default scheduler at these review rounds a day instead")
    parser.add_argument("--hold", type=_lines, metavar="0,20,40",
                        help="with --rounds: hold the new deck while more than this many cards wait")
    args = parser.parse_args(argv)
    if args.hold and not args.rounds:
        parser.error("--hold needs --rounds")
    if args.hold:
        print(pacing_report(args.days, args.seeds, args.skip, args.rounds, args.hold))
    elif args.rounds:
        print(round_report(args.days, args.seeds, args.skip, args.rounds))
    else:
        print(report(args.days, args.seeds, args.skip))
    return 0


if __name__ == "__main__":
    sys.exit(main())
