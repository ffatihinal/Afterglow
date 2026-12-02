# The Afterglow scoring algorithm

> Status: **v0.1 — heuristic priors.** Every tunable number lives in
> [`packages/core/src/scoring/weights.ts`](../packages/core/src/scoring/weights.ts) and is expected to
> change once user ratings exist (see §7).

## 1. What makes a sunset memorable?

A "sunny day" is not the same as a great sunset. A cloudless sky gives a clean but plain
gradient; the skies people photograph happen when **sunlight, already reddened by its long path
through the atmosphere, lights the underside of clouds above the observer**. That requires two
things at once, in two _different_ places:

| Where                                                 | What we want                                                       | Why                                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| **The light path**: 50–300 km towards the setting sun | **No low cloud** (little thick mid cloud)                          | The sun's rays must reach the clouds above you. A low deck on the horizon blocks them. |
| **The canvas**: above the observer (≤ 50 km)          | **Partial mid/high cloud** (altocumulus, cirrus) – roughly 30–70 % | Something has to catch and reflect the light; total overcast is a lid, not a canvas.   |

Corfidi also stresses that a cloud must be _high_ enough to intercept sunlight that has not
passed through the hazy boundary layer, which is why mid/high cloud form the canvas and low cloud
counts as an obstacle [1].

## 2. Geometry

### 2.1 Where is the sun setting?

Sunset time and **azimuth** (compass bearing of the setting sun) come from the standard NOAA
solar-position algorithm, as implemented by `suncalc`. In Istanbul the azimuth swings from
~238° (SW) at the winter solstice to ~302° (NW) at the summer solstice, so "the west" is a
different direction every week. That is why we sample _along the azimuth_ rather than due west.

### 2.2 How far west does it matter?

A sun ray that grazes the Earth's surface at sunset reaches altitude _h_ at a distance

$$d = \sqrt{2Rh + h^2} \approx \sqrt{2Rh}$$

| Cloud altitude | d      |
| -------------- | ------ |
| 3 km (altocu.) | 196 km |
| 6 km           | 277 km |
| 10 km (cirrus) | 357 km |

So clouds hundreds of kilometres away decide whether _your_ clouds get lit. We sample the
observer and points at **25, 50, 100, 200, 300 km** along the azimuth (great-circle "direct
problem", `geo/geodesic.ts`).

### 2.3 How long does the show last?

A cloud at height _h_ stays sunlit until the sun is $\delta = \arccos\big(R/(R+h)\big)$ below
the horizon (refraction ignored): ~1.8° for 3 km, ~3.2° for 10 km. High cloud therefore
produces the **afterglow** 10–20 minutes after sunset. Volcanic twilights are named
"afterglows" for this reason too [1].

## 3. Data

[Open-Meteo](https://open-meteo.com) (free for non-commercial use, no API key):

- `cloud_cover_low / mid / high` (%), `relative_humidity_2m`, `visibility`, `precipitation`.
  All six sample points × three models (**ECMWF IFS 0.25°, DWD ICON, NOAA GFS**) are fetched in
  **one** request.
- Air quality (CAMS): `aerosol_optical_depth`, `dust`, `pm2_5` at the observer.

Hourly values are linearly interpolated to the exact sunset minute. Precipitation is an hourly
_sum_ and is handled as buckets instead. Responses are validated with Zod. Some models
legitimately return `null` (ECMWF has no visibility), and that is kept as "unknown", never as 0.

## 4. Factors

Every factor is a pure function in `scoring/factors.ts` returning a value in [0, 1].

| Symbol | Name             | Definition (v0.1)                                                                                                                                      |
| ------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **B**  | blockage         | Distance-weighted mean of `min(1, low + 0.4·mid)` over the light-path points (weights peak at 200 km).                                                 |
| **L**  | light path       | $(1-B)^{1.5}$. A multiplicative **gate**.                                                                                                              |
| **c**  | coverage         | Distance-weighted mean (≤ 50 km) of $1-(1-\text{mid})(1-\text{high})$: random overlap of the two layers.                                               |
| **C**  | canvas           | $0.3 + 0.7\,e^{-((c-0.5)/0.25)^2}$. A bell peaking at 50 %; the 0.3 floor keeps clear skies from scoring zero.                                         |
| **O**  | overhead penalty | $0.9 \cdot \text{low}_0^2$ for low cloud directly overhead.                                                                                            |
| **A**  | clarity          | aerosol × humidity × visibility. **Clean air is best**: AOD ≤ 0.15 → 1, falling to 0.4 at AOD 0.8. RH above 70 % and visibility below 20 km reduce it. |
| **P**  | precipitation    | raining 0.15 · drizzle 0.5 · dry 0.75 · **clearing** (≥ 1 mm in the previous 6 h, dry now) 1.0                                                         |

**On aerosol:** our first draft rewarded "moderate" aerosol, following a popular belief that
haze makes sunsets redder. Corfidi argues the opposite for _tropospheric_ aerosol: haze and
dust mute colours, because large particles scatter all wavelengths roughly equally and absorb
light. That is why polluted megacities are not famous for their sunsets [1]. The spectacular red
skies after Krakatau or Tambora came from _stratospheric_ aerosol. Zerefos et al. estimated
AOD ≈ 0.05 in background conditions and ≈ 0.6 after those eruptions from the red/green ratio
of more than 500 paintings [2]. Surface AOD cannot tell the two layers apart, so we do not
reward high AOD. Rain that has just ended scrubs the boundary layer, which is the physical
basis of the "clearing" bonus.

## 5. Combination

$$\text{score} = 100 \cdot L \cdot (1 - O) \cdot (0.7\,C + 0.2\,A + 0.1\,P)$$

- **Gates multiply, qualities add.** A blocked horizon should zero the score no matter how
  pretty the canvas is. Among the qualities, a good canvas can partly make up for slight haze.
- The blend weights sum to 1, so a perfect day scores exactly 100 (asserted in tests).
- Labels: `< 25 dull`, `< 50 fair`, `< 75 good`, `≥ 75 spectacular`.

Reference scenarios (clean air, from the test suite):

| Scenario                       | Score |
| ------------------------------ | ----: |
| Cloudless                      |    49 |
| ~50 % cirrus, clear west       |    94 |
| Same, but low deck to the west |     8 |
| ~50 % cirrus, 40 % low west    |    55 |
| Thick mid overcast             |    24 |

## 6. Ensemble and confidence

Each model is scored separately. The final score is their mean, and

$$\text{confidence} = \text{clamp}(1 - \sigma/30) \cdot \frac{\text{usable models}}{\text{models}}$$

Disagreement (σ ≥ 15) is surfaced to the user as a reason (`models_disagree`) rather than
hidden.

## 7. Invariants (property-based tests)

These must hold for _any_ input, and fast-check generates thousands of random skies to check
them:

1. The score is finite and in [0, 100].
2. More low cloud on the light path never raises the score.
3. More low cloud overhead never raises the score.
4. Higher humidity never raises the score.
5. More aerosol never raises the clarity factor.
6. The ensemble score lies between the lowest and highest model score.

## 8. Calibration (planned)

After sunset, users rate what they saw (1–5). Each rating is stored with its factor vector
(L, C, O, A, P, coverage, blockage). Once ~200 ratings exist, an ordinal logistic regression
re-fits the weights, and the backtest (`pnpm backtest`) compares the old and new weights on the
same days before a change ships.

## 9. Known limitations

- Model cloud fractions are grid-cell averages (9–25 km). A small clear slot on the horizon can
  be invisible to them.
- Cloud _type_ and _thickness_ are not available, only fraction per layer.
- Local terrain and buildings blocking the horizon are ignored (planned: DEM horizon profile).
- The weights are expert priors, not yet fitted.

## References

1. Corfidi, S. F. _The Colors of Sunset and Twilight_ / _The Science of Sunsets_. NOAA/NWS Storm
   Prediction Center. https://www.spc.noaa.gov/publications/corfidi/sunset/
2. Zerefos, C. S., Gerogiannis, V. T., Balis, D., Zerefos, S. C., & Kazantzidis, A. (2007).
   Atmospheric effects of volcanic eruptions as seen by famous artists and depicted in their
   paintings. _Atmospheric Chemistry and Physics_, 7, 4027–4042.
   https://doi.org/10.5194/acp-7-4027-2007
3. Lynch, D. K., & Livingston, W. (2001). _Color and Light in Nature_ (2nd ed.). Cambridge
   University Press.
4. NOAA Global Monitoring Laboratory. _Solar Calculator_ and its equations.
   https://gml.noaa.gov/grad/solcalc/
