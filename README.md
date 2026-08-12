# HealthScan

A simple, client-side health screening website. Users enter patient details and test
results (blood glucose, blood pressure, lipid profile, liver panel, thyroid, urinalysis,
etc.), and the site runs them through a rule-based engine to flag possible conditions
with an explanation and recommendations. Results can be downloaded as a PDF.

**This is an educational screening tool, not a medical diagnosis.** All logic runs in
the browser — there is no backend or server.

## Login

A simple sign-in gate sits in front of the app (`login.html`). It's a soft, client-side
gate only — not real security, since the credentials live in `js/auth.js` in plain
sight. Accounts (both admin):

| Username | Password   |
|----------|------------|
| `admin`  | `admin123` |
| `lahari` | `admin123` |

## Prediction history

Every submitted assessment can be saved to a **JSON file you choose on your own
device**, using the browser's [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API)
— no server, no database. On the History page, connect an existing `history.json` (or
create a new one), and from then on:

- Every analyzed patient is appended to that file.
- The History page reads directly from it and lists past records, each expandable with
  a **Download PDF** and **Delete** action.
- The same file can be reconnected from another browser/device to see the same records
  there.

**Browser support:** Chrome and Edge only — Firefox and Safari haven't implemented the
File System Access API, so history won't be available there (the rest of the app still
works).

## Tech stack

Plain HTML, CSS, and JavaScript. PDF generation uses [jsPDF](https://github.com/parallax/jsPDF)
loaded from a CDN — no build step, no npm install required.

## Project structure

```
index.html        Assessment form + results page
login.html         Sign-in page
history.html        Past assessments page
css/style.css        Styling
js/rules.js          Disease-detection rule engine
js/app.js            Form handling, rendering, PDF export
js/auth.js           Hardcoded login + session (localStorage)
js/filestore.js       File System Access API wrapper (connect/read/write JSON file)
js/file-ui.js          "Connect a history file" status banner, shared by both pages
js/storage.js           History read/write on top of filestore.js
js/pdf.js                Shared PDF report generator
js/util.js                 Small helpers (HTML escaping)
```

## Run locally

Just open `index.html` in a browser, or serve the folder with any static server, e.g.:

```
npx serve .
```

## Deploy to GitHub Pages

1. Push this project to a GitHub repository.
2. In the repo, go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to `Deploy from a branch`.
4. Choose the branch (e.g. `main`) and folder `/ (root)`, then **Save**.
5. GitHub will publish the site at `https://<username>.github.io/<repo-name>/` within a
   minute or two.

## Extending the rules

All detection logic lives in `js/rules.js` as small, independent rule functions (one per
condition). Each rule reads from the `patient` object and pushes a finding
(`name`, `severity`, `explanation`, `recommendations`) when triggered, and is skipped
automatically if its required inputs are missing. Add a new rule by following the same
pattern and wiring any new input fields into `index.html` and `collectPatient()` in
`js/app.js`.
