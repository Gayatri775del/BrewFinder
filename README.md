# BrewFinder ☕

A cafe finder that helps students choose a place to study.

## Features
- Nearby and text search using the Google Maps JavaScript API
- Filters for distance, rating, budget and study tag
- Study tags, study score and distance on each cafe
- Sort by rating, study score or distance
- Favorites saved in the browser, and a "Surprise me" picker

## Built with
HTML, CSS, JavaScript, Google Maps API. Built with AI assistance.

## Run it
1. Get a key from https://developers.google.com/maps/demo-key
2. In `app.js`, replace `PASTE_YOUR_KEY_HERE` with your key. Do not commit your real key.
3. Open `index.html` with the VS Code Live Server extension and allow location.

## Limitations
- Tags and favorites stay in one browser.
- A demo key is for testing and may not provide photos.

## Screenshots
![Home page](home.png)
![Cafe results](results.png)

## What I learned
- How a website gets live data from an API.
- How to use async and await to wait for that data.
- How to save tags and favorites with localStorage.
