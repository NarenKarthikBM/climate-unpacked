# Climate Unpacked

A place to learn meteorology, climate dynamics and climate modelling in the browser, by trying things out. It is a personal project by [Naren Karthik](https://github.com/NarenKarthikBM).

## Status

The home page is live. The first tool, a vertical profile, is at [/vertical-profile/](https://climate-unpacked.narenwebworks.in/vertical-profile/) and is not linked from the home page yet.

## Run it locally

    python3 -m http.server

Then open http://localhost:8000, or http://localhost:8000/vertical-profile/ for the tool. There is no build step. Opening `index.html` straight from disk (a `file://` address) shows the words but not the 3D Earth, because the browser will not let the page use its pictures that way.

## Put it live

    ./deploy.sh

This uploads the home page's seven files and the `vertical-profile/` folder to AWS Amplify Hosting, which serves https://climate-unpacked.narenwebworks.in. It needs the AWS CLI, signed in to the right account. Pushing to GitHub does not update the site.

The app's custom headers in Amplify hold a Content-Security-Policy that blocks anything from other sites unless it is listed. The vertical profile needs this part in it:

    connect-src 'self' https://api.open-meteo.com https://s3.amazonaws.com/elevation-tiles-prod/;

## Files

- `index.html`: the words, the layout and the sources
- `scene.js`: draws the Earth, the ring of years and the four parts, in one WebGL2 shader
- `story.js`: the yearly temperatures, and what the picture shows at each scroll position
- `map.jpg`: the colours of land, sea floor and ice
- `parts.jpg`: where the land (red), ice (green) and cloud (blue) are; the cloud is invented
- `favicon.svg`, `apple-touch-icon.png`: icons for browser tabs and phone home screens
- `logo/`: the logo as SVG files
- `deploy.sh`: puts the site live
- `tools/make-pictures.py`: makes `map.jpg` and `parts.jpg`; the files it needs are listed at the top

In `vertical-profile/`:

- `index.html`: the layout and the look
- `page.js`: what the panel says, the dive from globe to cell, and the controls
- `air.js`: fetches the forecast and works out the parcel, CAPE, CIN, LCL, LFC, EL and static energies
- `column.js`: draws the profile
- `cell.js`: the 3D ground of one cell
- `globe.js`: the globe, its grid and its cities
- `wind.js`: the wind and cloud during the dive
- `export.js`: writes the CSV files
- `maplibre/`: the MapLibre GL JS library, unchanged, with its licence
- `earth.jpg`, `coast.json`, `cells.json`: the globe's colours, coastlines, and which grid cells are land

## Data

- Yearly global temperature, 1850 to 2025: [HadCRUT.5.1.0.0](https://www.metoffice.gov.uk/hadobs/hadcrut5/), © British Crown Copyright, Met Office, provided under an [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), taken from [datasets/global-temp](https://github.com/datasets/global-temp) and measured here from the 1850–1900 average
- The eleven warmest years: [World Meteorological Organization](https://wmo.int/media/press-release/wmo-confirms-2025-was-one-of-warmest-years-record)
- Carbon dioxide in March 1958 and May 2026: [Scripps Institution of Oceanography](https://today.ucsd.edu/story/annual-carbon-dioxide-peak-reaches-432-parts-per-million)
- Lower air warming, upper air cooling: [Santer and others, 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10193933)
- Coastlines and ice: [Natural Earth](https://github.com/nvkelso/natural-earth-vector)
- Heights and sea depth: ETOPO1 (NOAA)
- Colouring years by temperature follows Ed Hawkins' warming stripes

For the vertical profile:

- Forecast: NOAA GFS, [weather data by Open-Meteo.com](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each visitor's browser asks for it directly. It is free for non-commercial use, up to 10,000 calls a day per connection, and opening one cell counts as about 12
- Terrain: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS, from [many sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
- Globe: ETOPO1 (NOAA) and [Natural Earth](https://github.com/nvkelso/natural-earth-vector)

## Libraries

- [GSAP](https://gsap.com) 3.15.1 with ScrollTrigger, loaded from jsDelivr, under GreenSock's own free licence
- [MapLibre GL JS](https://maplibre.org) 5.24.1, kept in `vertical-profile/maplibre/`, under the BSD 3-Clause licence, for the cell's 3D ground
- Sofia Sans, Sofia Sans Extra Condensed, Barlow and Barlow Condensed, loaded from Google Fonts

## Licence

- The code is under the [MIT License](LICENSE).
- The words on the page are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- The data keep their sources' own terms; the sources are listed under [Data](#data).
