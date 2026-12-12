# Language Chinese

Open Chinese-learning materials for English speakers, with strong support for learners interested in technology, computer science, software, and AI/ML contexts.

## Project goals

- teach listening, reading, writing, and speaking in a clear progression
- publish reusable open educational content
- provide flashcards, quizzes, study plans, references, and evaluation pages
- stay accessible, professional, and GitHub Pages-friendly
- support general learners while offering a technical-language overlay

## Current status

This repository currently includes:

- MVP planning and specifications under `docs/`
- starter Level 0 curriculum content under `content/`
- a static study site with beginner routes, a dashboard, printable review materials, and self-checks under `site/`
- [interactive flashcards](site/flashcards/) with ten decks, Chinese, English or listening prompts, retry rounds and JSON/CSV downloads
- Choose **Type pinyin** to practice spelling and tones. Enter `nǐ hǎo` or `ni3hao3` and press Enter for feedback. Neutral tones can be unmarked or use 5. Checking an answer never changes your schedule until you rate the card.
- Full decks resume in the same tab after a reload or deck change. **Undo rating** restores the last card and its previous review date, even at the end of a round.
- A local [dashboard](site/dashboard/) with five checkable milestones and due-only reviews at 1, 3, 7, 14 and 30 days
- Preview upcoming review days or practice all due cards together, oldest first. Mixed reviews load only the decks you need and keep each card’s original schedule. With a practice button focused, use **L** to listen, **R** to reveal, **1** or **2** to rate, and **U** to undo.
- The dashboard updates when the next review comes due. If a deck fails to load during mixed practice, finish the available cards and retry the missing decks without repeating successful ratings.
- **Quick review** takes the five oldest due cards at a time. A missed card stays in that batch until you recall it. Use **S** on a practice button for a slower replay of the phrase.
- Choose **New cards only** to study unrated phrases without replacing your full-deck queue. Revealing a card previews the next review date; early practice keeps the existing date.
- GitHub Pages deployment workflow under `.github/workflows/`

## Preview the site

From the repository root, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [Start Here](http://127.0.0.1:8000/start-here/) for the beginner route or
the [dashboard](http://127.0.0.1:8000/dashboard/) for review. Serving `site/`
as the web root lets directory links resolve as they do on GitHub Pages.

## Repository structure

- `content/` — lessons, references, decks, study plans, evaluation content, templates
- `docs/` — product, curriculum, accessibility, roadmap, sourcing, and governance specs
- `scripts/` — location for future validation and export tools
- `site/` — public GitHub Pages site files

## Licensing

- Code and site infrastructure: **MIT**
- Original educational content: **CC BY-SA 4.0**

See:

- `LICENSE`
- `LICENSE-content.md`

## GitHub Pages

This repo is prepared for GitHub Pages deployment from GitHub Actions.

The workflow publishes `site/` directly on pushes to `main`. Edit the HTML in
`site/` when updating a lesson; changes in `content/` are not built automatically.

## Contributing

Please read `CONTRIBUTING.md` before contributing code, content, media, or data.

## Near-term roadmap

- add the remaining MVP references
- expand learner-facing HTML pages from the source content
- expand flashcard coverage and quiz interactions

## Audience

Primary audience:

- English-speaking beginners learning Chinese
- learners targeting software, product, CS, data, and AI/ML contexts

Secondary audience:

- general Chinese learners
- contributors and educators who want open learning materials
