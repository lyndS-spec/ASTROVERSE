# Sources and credits

All facts were checked against the pages below in December 2026. Text is written in our own words.
Counts that change over time (moons, spacecraft status) are given "as of December 2026".

## Facts: NASA
Each body has a NASA Science page and a matching 3D view in NASA's Eyes on the Solar System. Both are linked from the About tab.

| Body | NASA Science | Eyes on the Solar System |
| --- | --- | --- |
| Sun | https://science.nasa.gov/sun/ (facts: https://science.nasa.gov/sun/facts) | https://eyes.nasa.gov/apps/solar-system/#/sun |
| Mercury | https://science.nasa.gov/mercury/ (facts: https://science.nasa.gov/mercury/facts) | https://eyes.nasa.gov/apps/solar-system/#/mercury |
| Venus | https://science.nasa.gov/venus/ (facts: https://science.nasa.gov/venus/facts) | https://eyes.nasa.gov/apps/solar-system/#/venus |
| Earth | https://science.nasa.gov/earth/facts/ | https://eyes.nasa.gov/apps/solar-system/#/earth |
| Mars | https://science.nasa.gov/mars/ | https://eyes.nasa.gov/apps/solar-system/#/mars |
| Jupiter | https://science.nasa.gov/jupiter/ | https://eyes.nasa.gov/apps/solar-system/#/jupiter |
| Saturn | https://science.nasa.gov/saturn/ | https://eyes.nasa.gov/apps/solar-system/#/saturn |
| Uranus | https://science.nasa.gov/uranus/ | https://eyes.nasa.gov/apps/solar-system/#/uranus |
| Neptune | https://science.nasa.gov/neptune/ | https://eyes.nasa.gov/apps/solar-system/#/neptune |

Other NASA material:
- Sun layers and temperatures: https://www.nasa.gov/wp-content/uploads/2009/12/sun_lithograph.pdf
- Venus mapping (Magellan fact sheet): https://solarsystem.nasa.gov/magellan/fact1.html
- Mars, Perseverance driving record (12 October 2026): https://science.nasa.gov/blogs/perseverance-mars-rover/2026/10/12/nasas-perseverance-sets-off-world-record-for-total-distance-driven/
- Trivia: NASA Science, Solar System Exploration (https://science.nasa.gov/solar-system/) and About the Planets (https://science.nasa.gov/solar-system/planets/)

## Facts: other agencies
- BepiColombo reaching Mercury (November 2026), European Space Agency:
  https://www.esa.int/articles/about-us/directorates/operations/bepicolombo-safely-in-mercury-orbit-despite-unexpected-challenge
  and https://www.esa.int/Science_Exploration/Space_Science/BepiColombo/Latest_updates_BepiColombo_s_arrival_at_Mercury
- Mercury's axis tilt: ESA, "Meet Mercury", https://esa.int/Our_Activities/Space_Science/BepiColombo/Meet_Mercury
- Moon counts (Saturn 293, Jupiter 115, Uranus 29, Neptune 16, as of December 2026): NASA/JPL Solar System Dynamics,
  Planetary Satellite Discovery Circumstances, and the Moons pages on NASA Science. These numbers change often.

## Planet and Sun pictures (textures)
Sphere textures for the Sun and the eight planets are from **Solar System Scope**, https://www.solarsystemscope.com/textures/,
licensed under **Creative Commons Attribution 4.0 International** (https://creativecommons.org/licenses/by/4.0/).
They are based on NASA imagery data. They are wrapped around 3D spheres in A-Frame; the Saturn ring image is applied to a flat ring.

<!-- CONFIRM BEFORE SUBMITTING: this section assumes every file in public/textures came from Solar System Scope.
     If saturn_ring.png, uranus.jpg or neptune.jpg came from somewhere else, give that source and licence here. -->

## Fonts
- Roboto (Apache License 2.0), converted for A-Frame by the aframe-fonts project (https://github.com/etiennepinchon/aframe-fonts). Used for text inside VR. Files and licence in `public/fonts/roboto/`.
- Playfair, Unbounded and Outfit from Google Fonts (SIL Open Font License), loaded from fonts.googleapis.com.

## Software
- A-Frame 1.8 (MIT licence), https://aframe.io
- Express 5 (MIT licence), https://expressjs.com
- SQLite through Node.js's built-in `node:sqlite` module
