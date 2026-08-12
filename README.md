# HealthScan

A simple, client-side health screening website. Users enter patient details and test
results (blood glucose, blood pressure, lipid profile, liver panel, thyroid, urinalysis,
etc.), and the site runs them through a rule-based engine to flag possible conditions
with an explanation and recommendations. Results can be downloaded as a PDF.

**This is an educational screening tool, not a medical diagnosis.** All logic runs in
the browser — no backend, no server, no data is sent or stored anywhere.

## Tech stack

Plain HTML, CSS, and JavaScript. PDF generation uses [jsPDF](https://github.com/parallax/jsPDF)
loaded from a CDN — no build step, no npm install required.

## Project structure

```
index.html       Main page (form + results)
css/style.css     Styling
js/rules.js       Disease-detection rule engine
js/app.js         Form handling, rendering, PDF export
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
