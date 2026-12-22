# Survey of Attitude towards AI using 4 Quadrants

An interactive, privacy-first web application that maps human attitudes towards artificial intelligence (AI) onto a normalized two-dimensional Cartesian plane (\[-1.0, +1.0\] x \[-1.0, +1.0\]).

## Core Idea: Why Two Orthogonal Axes?

Public discussions around AI often collapse diverse perspectives onto a single one-dimensional line (Anti-AI vs. Pro-AI).
However, a 1D spectrum cannot distinguish between people who reject AI tools altogether and people who actively use or build frontier AI while worrying about its long-term consequences.

By separating advocacy from expected trajectory onto two independent axes spanning \[-1.0, +1.0\], different perspectives can be represented clearly without tribal labels.

```
         Outlook
           ^
      +1.0 |
           |
           |
           |
           |
 ----------+----------> Advocacy
 -1.0      |      +1.0
           |
           |
           |
      -1.0 |
```

- Horizontal Axis (X): Advocacy
  - -1.0: Strong avoidance or opposition to using AI tools.
  - +1.0: Active, voluntary adoption and advocacy of AI workflows.
- Vertical Axis (Y): Expected Trajectory or Outlook
  - -1.0: Anticipates severe technical, economic, or societal harm.
  - +1.0: Anticipates net breakthroughs, human empowerment, and smooth societal adaptation.

## Why Continuous Coordinates Matter More Than Rigid Boxes

While the coordinate plane divides naturally into 4 quadrants, 4 axis boundaries, and the origin (0.00, 0.00), discrete quadrant labels inevitably create boundary artifacts near zero.

- Two people sitting at (+0.05, +0.05) and (-0.05, -0.05) lie close together in Euclidean distance (approx 0.14) and hold very similar, moderate viewpoints—even though hard axis lines place them in opposite quadrants.
- Conversely, two people inside the same quadrant at (+0.05, +0.05) and (+0.95, +0.95) sit far apart (approx 1.27) and hold dramatically different views.

Each axis is partitioned into 9 intensity intervals.

| Interval | Horizontal Classification (X) | Vertical Classification (Y) |
|---------|---------------------------------|-------------------------------|
| \[-1.00, -0.75) | Very anti-AI | Very pessimistic about AI outlook |
| \[-0.75, -0.50) | Anti-AI	| Pessimistic about AI outlook |
| \[-0.50, -0.25) | Moderately anti-AI | Moderately pessimistic about AI outlook |
| \[-0.25,  0.00) | Slightly anti-AI | Slightly pessimistic about AI outlook |
| 0.00 | Neutral about AI | Neutral about AI outlook |
| (0.00,  0.25\] | Slightly pro-AI | Slightly optimistic about AI outlook |
| (0.25,  0.50\] | Moderately pro-AI | Moderately optimistic about AI outlook |
| (0.50,  0.75\] | Pro-AI | Optimistic about AI outlook |
| (0.75,  1.00\] | Very pro-AI | Very optimistic about AI outlook |

## Methodology & Scoring

The survey consists of 20 profession-neutral statements (10 for horizontal axis, 10 for vertical axis), interleaved to reduce response bias.

Each statement is rated on a symmetric 5-point Likert scale:

- -2: Strongly Disagree
- -1: Disagree
- 0: Neutral
- +1: Agree
- +2: Strongly Agree

Reverse-scored items `("reverse": true)` are multiplied by -1 before summing, and each axis is normalized into \[-1.0, +1.0\] in 0.05 increments.

## Features

- **100% Client-Side & Privacy-First**  
  Zero backend servers, zero tracking, and no external data collection.  
  All calculations and plotted points stay locally in your browser session.
- **Multi-Point Comparison & Point Inspector**  
  Plot multiple attempts or compare viewpoints on the same device.  
  Click any plotted dot to inspect its exact (X, Y) coordinates, region, and 9-tier profile.  
  Click empty canvas space to return to the latest result.
- **Interactive Point Management**  
  Toggle `Remove Points` mode to delete individual dots directly on the chart (or via the legend), or clear all points at once.
- **Multi-Language Support**  
  Switch languages dynamically without losing answered questions or plotted points.

## Architecture & Project Structure

Built with zero external frameworks or build tools using vanilla HTML5, CSS3, and ES6+ JavaScript.

The top-level folder contains files such as `index.html`, `style.css` and `app.js`.

Webpage text strings are stored in separate files, so that multiple languages can be supported without having their text strings hardcoded in the HTML or JS file.
Text strings are stored in locale-specific JSON files in the `locales` folder.

## Design Principles

- **Separation of Concerns**  
  All survey statements, Likert labels, interval thresholds, and UI templates live in locales/\*.json, making it straightforward to add new languages.
- **Functional Core + Imperative Shell**  
  Pure functions are decoupled from DOM manipulation and HTML5 \<canvas\> rendering.
- **Grammar-Safe Localization**  
  UI templates use named placeholders rather than string concatenation so different languages render naturally.

## Running Locally

Browsers restrict fetch requests over the file:// protocol. Serve the project directory using any local static HTTP server:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## License

This project is open source and available under the MIT License.
