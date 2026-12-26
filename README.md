# The wombat who moved in

**Visit the site: https://ficcc.github.io/wombat-australia/**

A free website for children aged 7 to 12. It has a wombat in 3D to spin around, and the true story of one northern hairy-nosed wombat who was moved to a new home in 2016. Every fact links to its source.

It is one of the [Australian Animal Stories](https://ficcc.github.io/bush-and-burrow/), and a sister of [Humpback whales around Australia](https://ficcc.github.io/humpbacks-australia/) and [Platypuses of Tidbinbilla](https://ficcc.github.io/platypus-australia/).

## What it shows

- **The front page**: a wombat in 3D. Tap a part to see what it does and how we know. Below it are the seven chapters of the story. Devices without 3D get a picture and the same words.
- **The wombat who moved in** (`story.html`): a trap shuts, and one wombat is chosen to move. Scroll from the last 35 wombats at Epping Forest to their second home, and see how he gets on as the new one, until somebody else is the new one there. On the way, find the trap that shut, dig a burrow, visit nine burrows before sunrise, name the animals on camera, and find out from a hair who walked by.
- **Sources** (`sources.html`): who told us each fact, what the sources disagree on, what we could not find out, and what we made up.

## What it does not show

- Where these wombats live. They are in danger, and their homes are closed to visitors. Nothing on the site is a map.
- Who is related to whom, and other things that are for grown-ups. Children read this site, often without one beside them. The pages we link to tell more.
- How he travelled. We found no page that tells it.
- Where he is now. We found no news of him after 2017.
- A name for him. We did not find one, and do not give him a made-up name.

`tests/unit/story-words.test.ts` fails when a page says one of these things.

## Running it

You need Node 22 or later.

```
npm ci
npm run dev        # opens the site for editing
npm run build      # writes the finished site to dist/
```

Checks: `npm run typecheck`, `npm test`, `npm run e2e` (browser tests) and `npm run check:private`. The browser tests draw 3D on the graphics card. Only on GitHub, which has none, does the processor do it.

`scripts/pictures.ts` makes the pictures of the front page from the 3D wombat and from the chapters themselves. Run it by hand when they change.

## Where things are

| Folder | What is in it |
|---|---|
| `content/` | Every fact with its source, and the numbers of the story |
| `site/` | The website: three pages, their styles and scripts |
| `site/src/draw/` | The pictures of the chapters, drawn on canvas |
| `site/src/games/` | The five games |
| `site/src/front/` | The 3D wombat |
| `build/` | Puts the facts, the sources and the licences into the site when it is built |
| `shared/` | Dates |
| `tests/` | Unit tests, and browser tests of every page, chapter and game |

To change a fact, edit `content/story.json` or `content/parts.json`, open the source, and update `checked`. The short wording is in `site/story.html` and `site/index.html`. Every number on the pages is held against `content/numbers.json` by `tests/unit/story-words.test.ts`, so a wrong one fails the tests.

The words are all in the pages, so they can be read without JavaScript. Visitors who ask their device for less motion get the same words and games beside still pictures, and so do very low screens, where a moving chapter would not fit. The site is made for browsers from early 2022 on.

## Privacy

Nothing is collected from anyone. The site asks no other site for anything, sets no cookies and stores nothing. There is no sound.

## Licences

The code is under the MIT licence. The facts belong to the people who found them: see [SOURCES.md](SOURCES.md). The lettering (Source Serif 4 and Source Sans 3, SIL Open Font License) and the 3D library (three.js, MIT) come with their own licences: a build puts them beside the pages, in `licences.txt`.
