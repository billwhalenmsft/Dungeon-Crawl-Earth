# Sharing this with Matt Dinniman

The plan is to show this project to the author before it goes anywhere or
grows any further — this page exists to make that easy. It states, in one
place, exactly what the project does with his world and where the lines were
drawn, so he (or anyone acting for him) can evaluate it in two minutes.

## What this is

An unofficial, non-commercial fan game set in the world of *Dungeon Crawler
Carl*: a browser roguelike where the player is an original crawler on the
Earth season of the show. Canon supplies the frame — the Borant Corporation,
the floor structure, boss ranks, box types, bopca-staffed safe rooms, Zev and
Odette in their canonical roles. The player's story is original and runs
parallel to the books, never through them: the Royal Court of Princess Donut
headlines the same season in broadcast dispatches but never appears on the
player's floor.

## Where the lines were drawn

- **No text from the books appears in the game.** Every line of dialogue,
  narration, item text and achievement copy was written for this project.
  Canon contributed facts (names, places, structure), never sentences.
- **No audio from the audiobooks is used, and no narrator's voice is cloned
  or imitated.** The audiobooks' one-performer-many-voices approach inspired
  the *technique*; the game's recorded character voices are original castings
  generated from openly licensed speech models (LibriTTS-R, CC BY 4.0, via
  Piper TTS).
- **Non-commercial, clearly labeled.** The title screen and README both carry
  an unofficial-fan-work disclaimer. Nothing is sold, and nothing will be.
- **Takedown on request.** If the rightsholder wants this changed or gone, it
  gets changed or goes. No argument.
- **Canon characters stay in canon-shaped roles.** Named book characters
  appear only where any crawler would encounter them (a PR liaison, an
  after-show host, season news about the headline party). Individuals the
  books leave anonymous (the player's safe-room bopca) are original
  characters of a canonical kind.

## What we would ask him

1. Is he comfortable with this existing publicly as a free fan game?
2. The most-requested future feature is **playing as Carl and Princess
   Donut**. That stages his actual protagonists, so it is deliberately not
   built — it happens only with his explicit blessing, or not at all.
3. Whatever conditions he'd want (credit line, linkbacks to the books,
   things to avoid), they get implemented.

## Where to reach him

His official site is [mattdinniman.com](https://mattdinniman.com), and he is
active on [X](https://x.com/mattdinniman) and
[Facebook](https://www.facebook.com/mattdinnimanauthor/). He is known for
being unusually engaged with his fan community, which is a reason for
optimism — and not a substitute for asking.

## A draft note (edit freely — this should sound like you)

> Hi Matt — huge fan of the series and the audiobooks. I've been building a
> free, non-commercial fan game: a browser roguelike set on the Earth season
> of the crawl, where you play an original crawler (the Royal Court turns up
> in the season's broadcast chatter, but the player never crosses their
> path). The System narrates runs aloud, safe rooms have a bopca, Zev handles
> the sponsor spots, and class selection interrupts you at the end of the
> second floor, where it belongs.
>
> Before showing it to anyone else — or making it playable anywhere — I
> wanted you to see it first. All the text in it is original, nothing is
> lifted from the books or audiobooks, and nobody's voice is cloned. Here's
> a page with screenshots and a few of the character voices: [link].
>
> If you're not comfortable with any of it — or all of it — say the word and
> I'll change or remove whatever you like. And if you're ever open to a fan
> game featuring Carl and Donut as playable, that's the thing I'd most love
> to build, but only with your OK. Either way, thanks for the books.

## Making the link

The repository deploys an **info page** to GitHub Pages automatically (see
`.github/workflows/deploy.yml` and `site/`) — screenshots, voice samples and
the IP posture, deliberately **not** the playable game. The game stays
local-only (`npm run dev`) until the author has seen the project; publishing
it later is a one-line change in the workflow (upload `dist` instead of
`site`).

One-time setup: repository **Settings → Pages → Source: GitHub Actions**.
After the next push the page is live at the repository's Pages URL — that's
the link for the note above.
