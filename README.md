# HEARD project page

Static site for *Heard: Is Empathy Audible? Benchmarking Spoken Empathy in Voice Agents*. Plain HTML, CSS and
JavaScript (no framework, no build step), served as-is by GitHub Pages.

## Contents

| Path | What it is |
|---|---|
| `index.html` | the page |
| `assets/css/style.css`, `assets/js/app.js` | styles and the interactive charts, explorer and players |
| `assets/img/overview.png`, `assets/img/latency_*.png` | the paper's overview figure and its three latency figures |
| `data/*.json` | rankings with 95% CIs and rating groups (per question and pooled per track), MISC code shares, length / opener / stock-phrase statistics, delivery and client-tone examples |
| `data/instances/<id>.json` | the 5 moments in the reply explorer: dialogue, every system's reply with MISC codes, and the judge's verdicts and reasoning (loaded on demand) |
| `audio/<id>/<system>.mp3` | model renditions for the 5 delivery listening examples, plus the client-tone examples |
| `tools/build_data.py` | rebuilds `data/` and `audio/` from the HEARD repository |

Delivery examples include the selected original therapist reference recordings alongside model renditions.
Therapist recordings come from the AnnoMI demonstration videos; client source audio is not included.

## Preview locally

```sh
python3 -m http.server 8000      # then open http://localhost:8000
```

The page loads its data with `fetch`, so it must be served over HTTP; opening `index.html` directly
from disk shows a message instead of the charts.

## Rebuild the data

```sh
python3 tools/build_data.py      # expects ../HEARD, ../content_style_figures and ../aggregate_rank next to this folder
```

## Deploy on GitHub Pages

A site at `https://<name>.github.io` must live in a repository named `<name>.github.io` owned by the
user or organization `<name>`. For `HEARD.github.io` that means an organization (or user) called
`HEARD`; otherwise use a project page, e.g. a repository `heard` served at
`https://<user>.github.io/heard/` (all paths here are relative, so either works).

1. Create the repository and push this folder's contents to its default branch.
2. Settings → Pages → Build and deployment: "Deploy from a branch", branch `main`, folder `/ (root)`.

Before the paper is public, keep the author names, paper link and code link as placeholders
(`index.html`, hero section and citation): the submission is under anonymous review.
